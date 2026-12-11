import Foundation
import SQLite3

private let SQLITE_TRANSIENT_DESTRUCTOR = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

private enum SQLiteBindValue {
    case text(String)
    case int(Int)
    case int64(Int64)
    case double(Double)
    case null
}

final class SQLiteDatabase {
    static let shared = SQLiteDatabase()

    private let queue = DispatchQueue(label: "com.straycat.cookingcat.sqlite")
    private var db: OpaquePointer?
    private var onboardingGoalsCache: [String] = [
        "Mới tập nấu",
        "Nấu nhanh 15 phút",
        "Cơm nhà tiết kiệm",
        "Ăn nhẹ lành mạnh"
    ]

    private let defaultWelcomeMessage =
        "Meo! Bạn cứ bấm micro để hỏi bằng giọng nói khi tay đang bận nấu nhé, mình sẽ trả lời và đọc to lại cho bạn nghe!"

    private let isoFormatterWithFractional: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()

    private let isoFormatterBasic: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime]
        return f
    }()

    private init() {
        queue.sync {
            openAndInitialize()
        }
    }

    deinit {
        if let db = db {
            sqlite3_close(db)
        }
    }

    // MARK: - Public API

    func healthCheckData() -> Data {
        return queue.sync {
            let ok = checkDbReady()
            let key = getGeminiApiKeyLocked()
            let payload: [String: Any] = [
                "ok": ok,
                "db": ok,
                "platform": "ios",
                "aiConfigured": !key.isEmpty
            ]
            return serializeJsonData(payload)
        }
    }

    func handleRequest(
        method: String,
        path: String,
        bodyJson: String?,
        completion: @escaping (_ status: Int, _ jsonString: String) -> Void
    ) {
        let upperMethod = method.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        let parsedUrl = parseRequestUrl(path)
        let cleanPath = parsedUrl.path
        let queryParams = parsedUrl.query
        let segments = cleanPath.split(separator: "/").map(String.init)
        let body = parseJsonObject(bodyJson)

        // POST /api/ai/chat may perform an async URLSession call to Gemini API
        if upperMethod == "POST" && cleanPath == "/api/ai/chat" {
            handleAiChat(body: body, completion: completion)
            return
        }

        queue.async { [weak self] in
            guard let self = self else {
                completion(500, #"{"error":"Database unavailable"}"#)
                return
            }
            let (status, payload) = self.dispatchSyncRequest(
                method: upperMethod,
                cleanPath: cleanPath,
                segments: segments,
                queryParams: queryParams,
                body: body
            )
            let json = self.serializeJsonString(payload)
            completion(status, json)
        }
    }

    // MARK: - Initialization & Schema

    private func openAndInitialize() {
        let fm = FileManager.default
        let appSupport = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? fm.temporaryDirectory
        let dirURL = appSupport.appendingPathComponent("CookingCat", isDirectory: true)
        do {
            try fm.createDirectory(at: dirURL, withIntermediateDirectories: true, attributes: nil)
        } catch {
            // Directory creation failure will surface during sqlite3_open_v2
        }

        let dbURL = dirURL.appendingPathComponent("bep_meo.sqlite")
        var openedDb: OpaquePointer?
        let flags = SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FULLMUTEX
        if sqlite3_open_v2(dbURL.path, &openedDb, flags, nil) != SQLITE_OK {
            if let openedDb = openedDb {
                sqlite3_close(openedDb)
            }
            return
        }
        self.db = openedDb

        _ = execute("PRAGMA journal_mode = WAL;")
        _ = execute("PRAGMA foreign_keys = ON;")
        _ = execute("PRAGMA busy_timeout = 5000;")

        initSchema()
        seedDatabaseIfNeeded()
    }

    private func checkDbReady() -> Bool {
        guard db != nil else { return false }
        let rows = query("SELECT 1 AS ok")
        return (rows.first?["ok"] as? Int) == 1
    }

    private func initSchema() {
        let schemaStatements = [
            """
            CREATE TABLE IF NOT EXISTS user_settings (
              id INTEGER PRIMARY KEY CHECK (id = 1),
              user_name TEXT NOT NULL,
              user_title TEXT NOT NULL,
              user_bio TEXT NOT NULL,
              dark_mode INTEGER NOT NULL DEFAULT 0,
              timer_sound INTEGER NOT NULL DEFAULT 1,
              voice_enabled INTEGER NOT NULL DEFAULT 1,
              default_servings INTEGER NOT NULL DEFAULT 1 CHECK (default_servings IN (1, 2, 4)),
              daily_reminder_time TEXT NOT NULL DEFAULT '18:00',
              goals_json TEXT NOT NULL DEFAULT '[]',
              has_completed_onboarding INTEGER NOT NULL DEFAULT 0,
              active_recipe_id TEXT NOT NULL DEFAULT 'tamagoyaki',
              active_step_index INTEGER NOT NULL DEFAULT 0,
              gemini_api_key TEXT NOT NULL DEFAULT '',
              stats_reset_at TEXT,
              updated_at TEXT NOT NULL
            );
            """,
            """
            CREATE TABLE IF NOT EXISTS recipes (
              id TEXT PRIMARY KEY,
              title TEXT NOT NULL,
              image TEXT NOT NULL,
              duration_minutes INTEGER NOT NULL,
              difficulty TEXT NOT NULL CHECK (difficulty IN ('Siêu dễ', 'Dễ làm')),
              categories_json TEXT NOT NULL,
              keywords TEXT NOT NULL,
              required_ingredients_json TEXT NOT NULL,
              short_desc TEXT NOT NULL,
              cat_tip TEXT NOT NULL,
              default_cook_count INTEGER NOT NULL DEFAULT 0,
              ingredients_json TEXT NOT NULL,
              steps_json TEXT NOT NULL,
              sort_order INTEGER NOT NULL DEFAULT 0
            );
            """,
            """
            CREATE TABLE IF NOT EXISTS fridge_ingredients (
              id TEXT PRIMARY KEY,
              label TEXT NOT NULL,
              is_custom INTEGER NOT NULL DEFAULT 0,
              selected INTEGER NOT NULL DEFAULT 0,
              sort_order INTEGER NOT NULL DEFAULT 0,
              created_at TEXT NOT NULL
            );
            """,
            """
            CREATE TABLE IF NOT EXISTS favorites (
              recipe_id TEXT PRIMARY KEY REFERENCES recipes(id) ON DELETE CASCADE,
              created_at TEXT NOT NULL
            );
            """,
            """
            CREATE TABLE IF NOT EXISTS shopping_items (
              id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              amount TEXT NOT NULL,
              item_group TEXT NOT NULL CHECK (item_group IN ('fresh', 'pantry')),
              checked INTEGER NOT NULL DEFAULT 0,
              fridge_key TEXT,
              created_at TEXT NOT NULL
            );
            """,
            """
            CREATE TABLE IF NOT EXISTS meal_plans (
              id TEXT PRIMARY KEY,
              when_label TEXT NOT NULL,
              title TEXT NOT NULL,
              meta_label TEXT NOT NULL,
              status TEXT NOT NULL CHECK (status IN ('completed', 'planned')),
              recipe_id TEXT NOT NULL,
              duration_minutes INTEGER NOT NULL,
              created_at TEXT NOT NULL
            );
            """,
            """
            CREATE TABLE IF NOT EXISTS cook_logs (
              id TEXT PRIMARY KEY,
              recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
              recipe_title TEXT NOT NULL,
              duration_minutes INTEGER NOT NULL,
              rating_label TEXT NOT NULL CHECK (rating_label IN ('Ngon xuất sắc', 'Vừa miệng')),
              cooked_at TEXT NOT NULL,
              is_baseline INTEGER NOT NULL DEFAULT 0
            );
            """,
            "CREATE INDEX IF NOT EXISTS idx_cook_logs_cooked_at ON cook_logs(cooked_at);",
            "CREATE INDEX IF NOT EXISTS idx_cook_logs_recipe_id ON cook_logs(recipe_id);",
            """
            CREATE TABLE IF NOT EXISTS journal_entries (
              id TEXT PRIMARY KEY,
              recipe_id TEXT NOT NULL,
              title TEXT NOT NULL,
              image TEXT NOT NULL,
              time_label TEXT NOT NULL,
              cooked_at TEXT NOT NULL,
              duration_minutes INTEGER NOT NULL,
              rating_label TEXT NOT NULL CHECK (rating_label IN ('Ngon xuất sắc', 'Vừa miệng')),
              note TEXT NOT NULL,
              tags_json TEXT NOT NULL
            );
            """,
            "CREATE INDEX IF NOT EXISTS idx_journal_cooked_at ON journal_entries(cooked_at);",
            """
            CREATE TABLE IF NOT EXISTS skills (
              id TEXT PRIMARY KEY,
              title TEXT NOT NULL,
              desc TEXT NOT NULL,
              duration_label TEXT NOT NULL,
              icon TEXT NOT NULL,
              accent_bg TEXT NOT NULL,
              accent_text TEXT NOT NULL,
              done INTEGER NOT NULL DEFAULT 0,
              sort_order INTEGER NOT NULL DEFAULT 0
            );
            """,
            """
            CREATE TABLE IF NOT EXISTS quizzes (
              id TEXT PRIMARY KEY,
              question TEXT NOT NULL,
              options_json TEXT NOT NULL,
              correct_feedback TEXT NOT NULL,
              wrong_feedback TEXT NOT NULL,
              selected_option_index INTEGER,
              answered_correct INTEGER NOT NULL DEFAULT 0,
              answered_at TEXT,
              sort_order INTEGER NOT NULL DEFAULT 0
            );
            """,
            """
            CREATE TABLE IF NOT EXISTS ai_messages (
              id TEXT PRIMARY KEY,
              role TEXT NOT NULL CHECK (role IN ('user', 'model')),
              text TEXT NOT NULL,
              is_error INTEGER NOT NULL DEFAULT 0,
              created_at TEXT NOT NULL
            );
            """
        ]

        for sql in schemaStatements {
            _ = execute(sql)
        }

        // Ensure gemini_api_key column exists if migrating an older local SQLite file
        let cols = query("PRAGMA table_info(user_settings)")
        let hasGeminiKeyCol = cols.contains { ($0["name"] as? String) == "gemini_api_key" }
        if !hasGeminiKeyCol {
            _ = execute("ALTER TABLE user_settings ADD COLUMN gemini_api_key TEXT NOT NULL DEFAULT '';")
        }
    }

    // MARK: - Seeding

    private func loadSeedDictionary() -> [String: Any]? {
        let candidateURL =
            Bundle.main.url(forResource: "seed_data", withExtension: "json", subdirectory: "WebBundle")
            ?? Bundle.main.url(forResource: "seed_data", withExtension: "json")

        guard let url = candidateURL,
              let data = try? Data(contentsOf: url),
              let json = try? JSONSerialization.jsonObject(with: data, options: []) as? [String: Any]
        else {
            return nil
        }
        return json
    }

    private func seedDatabaseIfNeeded() {
        let seed = loadSeedDictionary()
        if let goals = seed?["onboardingGoals"] as? [String], !goals.isEmpty {
            onboardingGoalsCache = goals
        }

        let countRow = query("SELECT COUNT(*) AS cnt FROM recipes")
        let recipeCount = (countRow.first?["cnt"] as? Int) ?? 0
        if recipeCount > 0 {
            // Ensure user_settings singleton exists even if recipes already populated
            let settingsCount = (query("SELECT COUNT(*) AS cnt FROM user_settings WHERE id = 1").first?["cnt"] as? Int) ?? 0
            if settingsCount == 0 {
                seedSettingsRow(from: seed, nowIso: formatIso(Date()))
            }
            return
        }

        let now = Date()
        let nowIso = formatIso(now)

        _ = execute("BEGIN TRANSACTION;")
        var failed = false

        // 1. User settings
        if !seedSettingsRow(from: seed, nowIso: nowIso) {
            failed = true
        }

        // 2. Recipes
        let recipesArray = (seed?["recipes"] as? [[String: Any]]) ?? fallbackRecipes()
        var recipeMap: [String: (title: String, duration: Int)] = [:]
        for (idx, r) in recipesArray.enumerated() {
            guard let id = r["id"] as? String,
                  let title = r["title"] as? String else { continue }
            let image = (r["image"] as? String) ?? ""
            let duration = intValue(r["durationMinutes"], default: 15)
            let difficulty = (r["difficulty"] as? String) == "Dễ làm" ? "Dễ làm" : "Siêu dễ"
            let categoriesJson = serializeJsonString(r["categories"] ?? [])
            let keywords = (r["keywords"] as? String) ?? ""
            let requiredJson = serializeJsonString(r["requiredIngredients"] ?? [])
            let shortDesc = (r["shortDesc"] as? String) ?? ""
            let catTip = (r["catTip"] as? String) ?? ""
            let defaultCookCount = intValue(r["defaultCookCount"], default: 0)
            let ingredientsJson = serializeJsonString(r["ingredients"] ?? [])
            let stepsJson = serializeJsonString(r["steps"] ?? [])

            recipeMap[id] = (title: title, duration: duration)

            let ok = execute(
                """
                INSERT INTO recipes (
                  id, title, image, duration_minutes, difficulty, categories_json,
                  keywords, required_ingredients_json, short_desc, cat_tip,
                  default_cook_count, ingredients_json, steps_json, sort_order
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                bindings: [
                    .text(id), .text(title), .text(image), .int(duration), .text(difficulty),
                    .text(categoriesJson), .text(keywords), .text(requiredJson),
                    .text(shortDesc), .text(catTip), .int(defaultCookCount),
                    .text(ingredientsJson), .text(stepsJson), .int(idx)
                ]
            )
            if !ok { failed = true }
        }

        // 3. Fridge ingredients
        let fridgeArray = (seed?["fridgeIngredients"] as? [[String: Any]])
            ?? (seed?["fridgeOptions"] as? [[String: Any]])
            ?? fallbackFridgeIngredients()
        let selectedIds = Set((seed?["selectedIngredients"] as? [String]) ?? ["trung", "ca-chua", "com", "hanh-la"])

        for (idx, item) in fridgeArray.enumerated() {
            guard let id = item["id"] as? String,
                  let label = item["label"] as? String else { continue }
            let isCustom = boolValue(item["isCustom"], default: false) ? 1 : 0
            let selected = selectedIds.contains(id) ? 1 : 0
            let ok = execute(
                """
                INSERT INTO fridge_ingredients (id, label, is_custom, selected, sort_order, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                bindings: [.text(id), .text(label), .int(isCustom), .int(selected), .int(idx), .text(nowIso)]
            )
            if !ok { failed = true }
        }

        // 4. Favorites
        let favorites = (seed?["favorites"] as? [String]) ?? ["tamagoyaki"]
        for recipeId in favorites where recipeMap[recipeId] != nil {
            _ = execute(
                "INSERT OR IGNORE INTO favorites (recipe_id, created_at) VALUES (?, ?)",
                bindings: [.text(recipeId), .text(nowIso)]
            )
        }

        // 5. Shopping items
        let shoppingArray = (seed?["shoppingItems"] as? [[String: Any]]) ?? fallbackShoppingItems()
        for item in shoppingArray {
            guard let id = item["id"] as? String,
                  let name = item["name"] as? String else { continue }
            let amount = (item["amount"] as? String) ?? "1 phần"
            let group = (item["group"] as? String) == "pantry" ? "pantry" : "fresh"
            let checked = boolValue(item["checked"], default: false) ? 1 : 0
            let fridgeKey = (item["fridgeKey"] as? String).flatMap { $0.isEmpty ? nil : $0 }
            let ok = execute(
                """
                INSERT INTO shopping_items (id, name, amount, item_group, checked, fridge_key, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                bindings: [
                    .text(id), .text(name), .text(amount), .text(group), .int(checked),
                    fridgeKey.map { .text($0) } ?? .null, .text(nowIso)
                ]
            )
            if !ok { failed = true }
        }

        // 6. Meal plans
        let mealPlansArray = (seed?["mealPlans"] as? [[String: Any]]) ?? fallbackMealPlans()
        for plan in mealPlansArray {
            guard let id = plan["id"] as? String,
                  let whenLabel = plan["whenLabel"] as? String,
                  let title = plan["title"] as? String,
                  let recipeId = plan["recipeId"] as? String else { continue }
            let metaLabel = (plan["metaLabel"] as? String) ?? ""
            let status = (plan["status"] as? String) == "completed" ? "completed" : "planned"
            let duration = intValue(plan["durationMinutes"], default: 15)
            let ok = execute(
                """
                INSERT INTO meal_plans (id, when_label, title, meta_label, status, recipe_id, duration_minutes, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                bindings: [
                    .text(id), .text(whenLabel), .text(title), .text(metaLabel),
                    .text(status), .text(recipeId), .int(duration), .text(nowIso)
                ]
            )
            if !ok { failed = true }
        }

        // 7. Cook logs
        let cookLogsArray = (seed?["cookLogs"] as? [[String: Any]]) ?? fallbackCookLogs()
        let currentDayOfMonth = Calendar.current.component(.day, from: now)
        let maxDaysInMonth = max(0, currentDayOfMonth - 1)
        for (idx, log) in cookLogsArray.enumerated() {
            guard let recipeId = log["recipeId"] as? String,
                  let info = recipeMap[recipeId] else { continue }
            let id = (log["id"] as? String) ?? "cook-seed-\(idx + 1)"
            let recipeTitle = (log["recipeTitle"] as? String) ?? info.title
            let duration = intValue(log["durationMinutes"], default: info.duration)
            let ratingLabel = (log["ratingLabel"] as? String) == "Vừa miệng"
                ? "Vừa miệng"
                : ((log["ratingLabel"] as? String) == "Ngon xuất sắc" ? "Ngon xuất sắc" : (idx % 3 == 1 ? "Vừa miệng" : "Ngon xuất sắc"))
            let cookedAt: String
            if log["daysAgo"] != nil {
                let rawDaysAgo = intValue(log["daysAgo"], default: idx)
                let effectiveDaysAgo = idx < 5 ? rawDaysAgo : min(rawDaysAgo, maxDaysInMonth)
                let hour = intValue(log["hour"], default: 12)
                let minute = intValue(log["minute"], default: 15 + (idx % 30))
                cookedAt = isoDaysAgo(base: now, daysAgo: effectiveDaysAgo, hour: hour, minute: minute)
            } else if let explicitIso = log["cookedAt"] as? String, !explicitIso.isEmpty {
                cookedAt = explicitIso
            } else {
                let effectiveDaysAgo = idx < 5 ? idx : min(idx, maxDaysInMonth)
                cookedAt = isoDaysAgo(base: now, daysAgo: effectiveDaysAgo, hour: 12, minute: 15 + (idx % 30))
            }
            let isBaseline = boolValue(log["isBaseline"], default: true) ? 1 : 0
            let ok = execute(
                """
                INSERT INTO cook_logs (id, recipe_id, recipe_title, duration_minutes, rating_label, cooked_at, is_baseline)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                bindings: [
                    .text(id), .text(recipeId), .text(recipeTitle), .int(duration),
                    .text(ratingLabel), .text(cookedAt), .int(isBaseline)
                ]
            )
            if !ok { failed = true }
        }

        // 8. Journal entries
        let journalArray = (seed?["journalEntries"] as? [[String: Any]]) ?? fallbackJournalEntries()
        for (idx, entry) in journalArray.enumerated() {
            guard let id = entry["id"] as? String,
                  let recipeId = entry["recipeId"] as? String,
                  let title = entry["title"] as? String else { continue }
            let image = (entry["image"] as? String) ?? ""
            let timeLabel = (entry["timeLabel"] as? String) ?? "Hôm nay • 18:00"
            let cookedAt: String
            if entry["daysAgo"] != nil {
                let dAgo = intValue(entry["daysAgo"], default: idx)
                let h = intValue(entry["hour"], default: max(0, 18 - idx))
                let m = intValue(entry["minute"], default: max(0, 40 - idx * 10))
                cookedAt = isoDaysAgo(base: now, daysAgo: dAgo, hour: h, minute: m)
            } else if let explicitIso = entry["cookedAt"] as? String, !explicitIso.isEmpty {
                cookedAt = explicitIso
            } else {
                cookedAt = isoDaysAgo(base: now, daysAgo: idx, hour: max(0, 18 - idx), minute: max(0, 40 - idx * 10))
            }
            let duration = intValue(entry["durationMinutes"], default: 15)
            let ratingLabel = (entry["ratingLabel"] as? String) == "Vừa miệng" ? "Vừa miệng" : "Ngon xuất sắc"
            let note = (entry["note"] as? String) ?? ""
            let tagsJson = serializeJsonString(entry["tags"] ?? [])
            let ok = execute(
                """
                INSERT INTO journal_entries (id, recipe_id, title, image, time_label, cooked_at, duration_minutes, rating_label, note, tags_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                bindings: [
                    .text(id), .text(recipeId), .text(title), .text(image), .text(timeLabel),
                    .text(cookedAt), .int(duration), .text(ratingLabel), .text(note), .text(tagsJson)
                ]
            )
            if !ok { failed = true }
        }

        // 9. Skills
        let skillsArray = (seed?["skills"] as? [[String: Any]]) ?? fallbackSkills()
        for (idx, skill) in skillsArray.enumerated() {
            guard let id = skill["id"] as? String,
                  let title = skill["title"] as? String else { continue }
            let desc = (skill["desc"] as? String) ?? ""
            let durationLabel = (skill["durationLabel"] as? String) ?? "2 phút"
            let icon = (skill["icon"] as? String) ?? "pets"
            let accentBg = (skill["accentBg"] as? String) ?? "bg-light-surface-container dark:bg-dark-surface-container"
            let accentText = (skill["accentText"] as? String) ?? "text-light-primary dark:text-dark-primary"
            let done = boolValue(skill["done"], default: false) ? 1 : 0
            let ok = execute(
                """
                INSERT INTO skills (id, title, desc, duration_label, icon, accent_bg, accent_text, done, sort_order)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                bindings: [
                    .text(id), .text(title), .text(desc), .text(durationLabel),
                    .text(icon), .text(accentBg), .text(accentText), .int(done), .int(idx)
                ]
            )
            if !ok { failed = true }
        }

        // 10. Quizzes
        let quizzesArray = (seed?["quizzes"] as? [[String: Any]]) ?? fallbackQuizzes()
        for (idx, quiz) in quizzesArray.enumerated() {
            guard let id = quiz["id"] as? String,
                  let question = quiz["question"] as? String else { continue }
            let optionsJson = serializeJsonString(quiz["options"] ?? [])
            let correctFeedback = (quiz["correctFeedback"] as? String) ?? ""
            let wrongFeedback = (quiz["wrongFeedback"] as? String) ?? ""
            let ok = execute(
                """
                INSERT INTO quizzes (id, question, options_json, correct_feedback, wrong_feedback, selected_option_index, answered_correct, answered_at, sort_order)
                VALUES (?, ?, ?, ?, ?, NULL, 0, NULL, ?)
                """,
                bindings: [
                    .text(id), .text(question), .text(optionsJson),
                    .text(correctFeedback), .text(wrongFeedback), .int(idx)
                ]
            )
            if !ok { failed = true }
        }

        // 11. AI messages
        if let seedMessages = seed?["aiMessages"] as? [[String: Any]], !seedMessages.isEmpty {
            for msg in seedMessages {
                guard let id = msg["id"] as? String,
                      let text = msg["text"] as? String else { continue }
                let role = (msg["role"] as? String) == "user" ? "user" : "model"
                let isError = boolValue(msg["isError"], default: false) ? 1 : 0
                let createdAt = (msg["createdAt"] as? String) ?? nowIso
                _ = execute(
                    "INSERT INTO ai_messages (id, role, text, is_error, created_at) VALUES (?, ?, ?, ?, ?)",
                    bindings: [.text(id), .text(role), .text(text), .int(isError), .text(createdAt)]
                )
            }
        } else {
            let welcomeText = (seed?["initialAiWelcomeMessage"] as? String) ?? defaultWelcomeMessage
            _ = execute(
                "INSERT INTO ai_messages (id, role, text, is_error, created_at) VALUES (?, 'model', ?, 0, ?)",
                bindings: [.text("welcome-1"), .text(welcomeText), .text(nowIso)]
            )
        }

        if failed {
            _ = execute("ROLLBACK;")
        } else {
            _ = execute("COMMIT;")
        }
    }

    @discardableResult
    private func seedSettingsRow(from seed: [String: Any]?, nowIso: String) -> Bool {
        let s = seed?["settings"] as? [String: Any]
        let userName = (s?["userName"] as? String) ?? "Minh Anh"
        let userTitle = (s?["userTitle"] as? String) ?? "Mèo Tập Sự"
        let userBio = (s?["userBio"] as? String) ?? "Yêu thích các món cơm nhà nhanh gọn dưới 15 phút."
        let darkMode = boolValue(s?["darkMode"], default: false) ? 1 : 0
        let timerSound = boolValue(s?["timerSound"], default: true) ? 1 : 0
        let voiceEnabled = boolValue(s?["voiceEnabled"], default: true) ? 1 : 0
        let rawServings = intValue(s?["defaultServings"], default: 1)
        let defaultServings = [1, 2, 4].contains(rawServings) ? rawServings : 1
        let reminder = (s?["dailyReminderTime"] as? String) ?? "18:00"
        let goals = (s?["goals"] as? [String]) ?? ["Mới tập nấu"]
        let goalsJson = serializeJsonString(goals)
        let onboarding = boolValue(s?["hasCompletedOnboarding"], default: false) ? 1 : 0
        let activeRecipeId = (s?["activeRecipeId"] as? String) ?? "tamagoyaki"
        let activeStepIndex = max(0, intValue(s?["activeStepIndex"], default: 0))
        let geminiApiKey = (s?["geminiApiKey"] as? String) ?? ""

        return execute(
            """
            INSERT OR REPLACE INTO user_settings (
              id, user_name, user_title, user_bio, dark_mode, timer_sound,
              voice_enabled, default_servings, daily_reminder_time, goals_json,
              has_completed_onboarding, active_recipe_id, active_step_index,
              gemini_api_key, updated_at
            ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            bindings: [
                .text(userName), .text(userTitle), .text(userBio),
                .int(darkMode), .int(timerSound), .int(voiceEnabled),
                .int(defaultServings), .text(reminder), .text(goalsJson),
                .int(onboarding), .text(activeRecipeId), .int(activeStepIndex),
                .text(geminiApiKey), .text(nowIso)
            ]
        )
    }

    // MARK: - Request Dispatcher

    private func dispatchSyncRequest(
        method: String,
        cleanPath: String,
        segments: [String],
        queryParams: [String: String],
        body: [String: Any]
    ) -> (Int, [String: Any]) {
        guard db != nil else {
            return (500, ["error": "Cơ sở dữ liệu SQLite chưa sẵn sàng."])
        }

        // /api/health
        if method == "GET" && cleanPath == "/api/health" {
            let ok = checkDbReady()
            let key = getGeminiApiKeyLocked()
            return (ok ? 200 : 500, [
                "ok": ok,
                "db": ok,
                "platform": "ios",
                "aiConfigured": !key.isEmpty
            ])
        }

        // /api/bootstrap
        if method == "GET" && cleanPath == "/api/bootstrap" {
            let settings = getSettings()
            let recipes = getAllRecipes()
            let fridge = getFridgeState()
            let favorites = getFavorites()
            let shoppingItems = getShoppingItems()
            let mealPlans = getMealPlans()
            let journalEntries = getJournalEntries()
            let skills = getSkills()
            let quizzes = getQuizzes()
            let stats = computeStats()
            let chatMessages = getAiMessages()
            return (200, [
                "settings": settings,
                "onboardingGoals": onboardingGoalsCache,
                "recipes": recipes,
                "fridgeOptions": fridge.fridgeOptions,
                "selectedIngredients": fridge.selectedIngredients,
                "favorites": favorites,
                "shoppingItems": shoppingItems,
                "mealPlans": mealPlans,
                "journalEntries": journalEntries,
                "skills": skills,
                "quizzes": quizzes,
                "quizAnsweredCorrect": quizzes.contains { ($0["answeredCorrect"] as? Bool) == true },
                "stats": stats,
                "chatMessages": chatMessages
            ])
        }

        // /api/settings
        if cleanPath == "/api/settings" {
            if method == "GET" {
                return (200, ["settings": getSettings()])
            }
            if method == "PATCH" {
                return handlePatchSettings(body: body)
            }
        }

        // /api/recipes
        if method == "GET" && cleanPath == "/api/recipes" {
            return handleGetRecipes(queryParams: queryParams)
        }

        // /api/recipes/:id
        if method == "GET" && segments.count == 3 && segments[0] == "api" && segments[1] == "recipes" {
            let id = segments[2]
            guard let recipe = getRecipeById(id) else {
                return (404, ["error": "Không tìm thấy công thức món ăn."])
            }
            let favorites = getFavorites()
            let stats = computeStats()
            let cookCounts = (stats["cookCounts"] as? [String: Int]) ?? [:]
            return (200, [
                "recipe": recipe,
                "isFavorite": favorites.contains(id),
                "cookCount": cookCounts[id] ?? 0
            ])
        }

        // /api/favorites
        if method == "GET" && cleanPath == "/api/favorites" {
            return (200, ["favorites": getFavorites()])
        }

        // /api/favorites/:recipeId/toggle
        if method == "POST" && segments.count == 4 && segments[0] == "api" && segments[1] == "favorites" && segments[3] == "toggle" {
            let recipeId = segments[2]
            guard getRecipeById(recipeId) != nil else {
                return (404, ["error": "Không tìm thấy công thức món ăn."])
            }
            let existing = query("SELECT recipe_id FROM favorites WHERE recipe_id = ?", bindings: [.text(recipeId)])
            let isFavorite: Bool
            if !existing.isEmpty {
                _ = execute("DELETE FROM favorites WHERE recipe_id = ?", bindings: [.text(recipeId)])
                isFavorite = false
            } else {
                _ = execute(
                    "INSERT INTO favorites (recipe_id, created_at) VALUES (?, ?)",
                    bindings: [.text(recipeId), .text(formatIso(Date()))]
                )
                isFavorite = true
            }
            return (200, [
                "recipeId": recipeId,
                "isFavorite": isFavorite,
                "favorites": getFavorites()
            ])
        }

        // /api/fridge
        if cleanPath == "/api/fridge" {
            if method == "GET" {
                let fridge = getFridgeState()
                return (200, [
                    "fridgeOptions": fridge.fridgeOptions,
                    "selectedIngredients": fridge.selectedIngredients
                ])
            }
            if method == "POST" {
                return handlePostFridge(body: body)
            }
        }

        // /api/fridge/:id/toggle
        if method == "POST" && segments.count == 4 && segments[0] == "api" && segments[1] == "fridge" && segments[3] == "toggle" {
            let id = segments[2]
            guard let row = query("SELECT id, selected FROM fridge_ingredients WHERE id = ?", bindings: [.text(id)]).first else {
                return (404, ["error": "Không tìm thấy nguyên liệu."])
            }
            let currentSelected = ((row["selected"] as? Int) ?? 0) == 1
            let nextSelected = !currentSelected
            _ = execute(
                "UPDATE fridge_ingredients SET selected = ? WHERE id = ?",
                bindings: [.int(nextSelected ? 1 : 0), .text(id)]
            )
            let fridge = getFridgeState()
            return (200, [
                "id": id,
                "selected": nextSelected,
                "fridgeOptions": fridge.fridgeOptions,
                "selectedIngredients": fridge.selectedIngredients
            ])
        }

        // /api/fridge/:id
        if method == "DELETE" && segments.count == 3 && segments[0] == "api" && segments[1] == "fridge" {
            let id = segments[2]
            guard let row = query("SELECT id, is_custom FROM fridge_ingredients WHERE id = ?", bindings: [.text(id)]).first else {
                return (404, ["error": "Không tìm thấy nguyên liệu."])
            }
            if ((row["is_custom"] as? Int) ?? 0) != 1 {
                return (400, ["error": "Không thể xóa nguyên liệu mặc định của hệ thống."])
            }
            _ = execute("DELETE FROM fridge_ingredients WHERE id = ?", bindings: [.text(id)])
            let fridge = getFridgeState()
            return (200, [
                "fridgeOptions": fridge.fridgeOptions,
                "selectedIngredients": fridge.selectedIngredients
            ])
        }

        // /api/stats
        if method == "GET" && cleanPath == "/api/stats" {
            return (200, ["stats": computeStats()])
        }

        // /api/cook-logs
        if method == "POST" && cleanPath == "/api/cook-logs" {
            return handlePostCookLog(body: body)
        }

        // /api/stats/reset
        if method == "POST" && cleanPath == "/api/stats/reset" {
            return handleResetStats()
        }

        // /api/meal-plans
        if cleanPath == "/api/meal-plans" {
            if method == "GET" {
                let mealPlans = getMealPlans()
                let stats = computeStats()
                return (200, [
                    "mealPlans": mealPlans,
                    "savedMenusCount": stats["savedMenusCount"] ?? 0,
                    "plannedMenusCount": stats["plannedMenusCount"] ?? 0
                ])
            }
            if method == "POST" {
                return handlePostMealPlan(body: body)
            }
        }

        // /api/meal-plans/:id
        if segments.count == 3 && segments[0] == "api" && segments[1] == "meal-plans" {
            let id = segments[2]
            if method == "PATCH" {
                return handlePatchMealPlan(id: id, body: body)
            }
            if method == "DELETE" {
                let changes = executeWithChanges("DELETE FROM meal_plans WHERE id = ?", bindings: [.text(id)])
                if changes == 0 {
                    return (404, ["error": "Không tìm thấy lịch bữa ăn."])
                }
                let mealPlans = getMealPlans()
                let stats = computeStats()
                return (200, [
                    "mealPlans": mealPlans,
                    "savedMenusCount": stats["savedMenusCount"] ?? 0,
                    "plannedMenusCount": stats["plannedMenusCount"] ?? 0
                ])
            }
        }

        // /api/shopping
        if cleanPath == "/api/shopping" {
            if method == "GET" {
                return (200, ["shoppingItems": getShoppingItems()])
            }
            if method == "POST" {
                return handlePostShopping(body: body)
            }
        }

        // /api/shopping/clear-checked
        if method == "POST" && cleanPath == "/api/shopping/clear-checked" {
            let deletedCount = executeWithChanges("DELETE FROM shopping_items WHERE checked = 1")
            return (200, [
                "deletedCount": deletedCount,
                "shoppingItems": getShoppingItems()
            ])
        }

        // /api/shopping/sync-to-fridge
        if method == "POST" && cleanPath == "/api/shopping/sync-to-fridge" {
            return handleSyncShoppingToFridge()
        }

        // /api/shopping/add-missing
        if method == "POST" && cleanPath == "/api/shopping/add-missing" {
            return handleAddMissingShopping(body: body)
        }

        // /api/shopping/:id/toggle
        if method == "POST" && segments.count == 4 && segments[0] == "api" && segments[1] == "shopping" && segments[3] == "toggle" {
            let id = segments[2]
            guard let row = query("SELECT id, checked FROM shopping_items WHERE id = ?", bindings: [.text(id)]).first else {
                return (404, ["error": "Không tìm thấy món trong giỏ đi chợ."])
            }
            let nextChecked = ((row["checked"] as? Int) ?? 0) == 1 ? 0 : 1
            _ = execute("UPDATE shopping_items SET checked = ? WHERE id = ?", bindings: [.int(nextChecked), .text(id)])
            let items = getShoppingItems()
            var response: [String: Any] = ["shoppingItems": items]
            if let item = items.first(where: { ($0["id"] as? String) == id }) {
                response["item"] = item
            }
            return (200, response)
        }

        // /api/shopping/:id
        if segments.count == 3 && segments[0] == "api" && segments[1] == "shopping" {
            let id = segments[2]
            if method == "PATCH" {
                return handlePatchShopping(id: id, body: body)
            }
            if method == "DELETE" {
                let changes = executeWithChanges("DELETE FROM shopping_items WHERE id = ?", bindings: [.text(id)])
                if changes == 0 {
                    return (404, ["error": "Không tìm thấy món trong giỏ đi chợ."])
                }
                return (200, ["shoppingItems": getShoppingItems()])
            }
        }

        // /api/journal
        if cleanPath == "/api/journal" {
            if method == "GET" {
                let tag = queryParams["tag"]
                let q = queryParams["q"]
                return (200, ["journalEntries": getJournalEntries(tag: tag, searchQuery: q)])
            }
            if method == "POST" {
                return handlePostJournal(body: body)
            }
        }

        // /api/journal/:id
        if segments.count == 3 && segments[0] == "api" && segments[1] == "journal" {
            let id = segments[2]
            if method == "PATCH" {
                return handlePatchJournal(id: id, body: body)
            }
            if method == "DELETE" {
                let changes = executeWithChanges("DELETE FROM journal_entries WHERE id = ?", bindings: [.text(id)])
                if changes == 0 {
                    return (404, ["error": "Không tìm thấy nhật ký món ăn."])
                }
                return (200, ["journalEntries": getJournalEntries()])
            }
        }

        // /api/skills
        if method == "GET" && cleanPath == "/api/skills" {
            let skills = getSkills()
            let quizzes = getQuizzes()
            return (200, [
                "skills": skills,
                "quizzes": quizzes,
                "quizAnsweredCorrect": quizzes.contains { ($0["answeredCorrect"] as? Bool) == true }
            ])
        }

        // /api/skills/:id/toggle
        if method == "POST" && segments.count == 4 && segments[0] == "api" && segments[1] == "skills" && segments[3] == "toggle" {
            let id = segments[2]
            guard let row = query("SELECT id, done FROM skills WHERE id = ?", bindings: [.text(id)]).first else {
                return (404, ["error": "Không tìm thấy bài học kỹ năng."])
            }
            let nextDone = ((row["done"] as? Int) ?? 0) == 1 ? 0 : 1
            _ = execute("UPDATE skills SET done = ? WHERE id = ?", bindings: [.int(nextDone), .text(id)])
            let skills = getSkills()
            var response: [String: Any] = ["skills": skills]
            if let skill = skills.first(where: { ($0["id"] as? String) == id }) {
                response["skill"] = skill
            }
            return (200, response)
        }

        // /api/skills/:id
        if method == "PATCH" && segments.count == 3 && segments[0] == "api" && segments[1] == "skills" {
            let id = segments[2]
            guard let row = query("SELECT id, done FROM skills WHERE id = ?", bindings: [.text(id)]).first else {
                return (404, ["error": "Không tìm thấy bài học kỹ năng."])
            }
            let currentDone = (row["done"] as? Int) ?? 0
            let nextDone = (body["done"] as? Bool).map { $0 ? 1 : 0 } ?? currentDone
            _ = execute("UPDATE skills SET done = ? WHERE id = ?", bindings: [.int(nextDone), .text(id)])
            let skills = getSkills()
            var response: [String: Any] = ["skills": skills]
            if let skill = skills.first(where: { ($0["id"] as? String) == id }) {
                response["skill"] = skill
            }
            return (200, response)
        }

        // /api/quizzes/:id/answer
        if method == "POST" && segments.count == 4 && segments[0] == "api" && segments[1] == "quizzes" && segments[3] == "answer" {
            return handleAnswerQuiz(id: segments[2], body: body)
        }

        // /api/ai/messages
        if cleanPath == "/api/ai/messages" {
            if method == "GET" {
                return (200, ["messages": getAiMessages()])
            }
            if method == "DELETE" {
                _ = execute("BEGIN TRANSACTION;")
                _ = execute("DELETE FROM ai_messages;")
                let msgId = "welcome-\(nowMillis())"
                _ = execute(
                    "INSERT INTO ai_messages (id, role, text, is_error, created_at) VALUES (?, 'model', ?, 0, ?)",
                    bindings: [.text(msgId), .text(defaultWelcomeMessage), .text(formatIso(Date()))]
                )
                _ = execute("COMMIT;")
                return (200, ["messages": getAiMessages()])
            }
        }

        return (404, ["error": "API endpoint not found"])
    }

    // MARK: - Endpoint Handlers

    private func handlePatchSettings(body: [String: Any]) -> (Int, [String: Any]) {
        let current = getSettings()

        let nextUserName: String
        if let rawName = body["userName"] as? String {
            let trimmed = rawName.trimmingCharacters(in: .whitespacesAndNewlines)
            if trimmed.isEmpty {
                return (400, ["error": "Tên người dùng không được để trống."])
            }
            nextUserName = trimmed
        } else {
            nextUserName = (current["userName"] as? String) ?? "Minh Anh"
        }

        let currentTitle = (current["userTitle"] as? String) ?? "Mèo Tập Sự"
        let nextUserTitle: String
        if let rawTitle = body["userTitle"] as? String {
            let trimmed = rawTitle.trimmingCharacters(in: .whitespacesAndNewlines)
            nextUserTitle = trimmed.isEmpty ? currentTitle : trimmed
        } else {
            nextUserTitle = currentTitle
        }

        let nextUserBio: String
        if let rawBio = body["userBio"] as? String {
            nextUserBio = rawBio.trimmingCharacters(in: .whitespacesAndNewlines)
        } else {
            nextUserBio = (current["userBio"] as? String) ?? ""
        }

        let nextDarkMode = (body["darkMode"] as? Bool) ?? ((current["darkMode"] as? Bool) ?? false)
        let nextTimerSound = (body["timerSound"] as? Bool) ?? ((current["timerSound"] as? Bool) ?? true)
        let nextVoiceEnabled = (body["voiceEnabled"] as? Bool) ?? ((current["voiceEnabled"] as? Bool) ?? true)

        var nextDefaultServings = (current["defaultServings"] as? Int) ?? 1
        if let rawServings = body["defaultServings"] {
            let parsed = intValue(rawServings, default: -1)
            if ![1, 2, 4].contains(parsed) {
                return (400, ["error": "Số khẩu phần mặc định phải là 1, 2 hoặc 4."])
            }
            nextDefaultServings = parsed
        }

        var nextReminderTime = (current["dailyReminderTime"] as? String) ?? "18:00"
        if let rawTime = body["dailyReminderTime"] as? String {
            if !matchesReminderFormat(rawTime) {
                return (400, ["error": "Giờ nhắc nhở phải theo định dạng HH:MM."])
            }
            nextReminderTime = rawTime
        }

        let nextGoals: [String]
        if let rawGoals = body["goals"] as? [Any] {
            nextGoals = rawGoals
                .compactMap { $0 as? String }
                .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
                .filter { !$0.isEmpty }
        } else {
            nextGoals = (current["goals"] as? [String]) ?? []
        }

        let nextOnboarding = (body["hasCompletedOnboarding"] as? Bool)
            ?? ((current["hasCompletedOnboarding"] as? Bool) ?? false)

        var nextActiveRecipeId = (current["activeRecipeId"] as? String) ?? "tamagoyaki"
        if let rawRecipeId = body["activeRecipeId"] as? String {
            let trimmed = rawRecipeId.trimmingCharacters(in: .whitespacesAndNewlines)
            if !trimmed.isEmpty, getRecipeById(trimmed) != nil {
                nextActiveRecipeId = trimmed
            }
        }

        var nextActiveStepIndex = (current["activeStepIndex"] as? Int) ?? 0
        if let rawStep = body["activeStepIndex"] {
            let parsed = intValue(rawStep, default: -1)
            if parsed >= 0 {
                nextActiveStepIndex = parsed
            }
        }

        let nextGeminiApiKey: String
        if let rawKey = body["geminiApiKey"] as? String {
            nextGeminiApiKey = rawKey.trimmingCharacters(in: .whitespacesAndNewlines)
        } else {
            nextGeminiApiKey = (current["geminiApiKey"] as? String) ?? ""
        }

        _ = execute(
            """
            UPDATE user_settings
            SET user_name = ?, user_title = ?, user_bio = ?, dark_mode = ?,
                timer_sound = ?, voice_enabled = ?, default_servings = ?,
                daily_reminder_time = ?, goals_json = ?, has_completed_onboarding = ?,
                active_recipe_id = ?, active_step_index = ?, gemini_api_key = ?, updated_at = ?
            WHERE id = 1
            """,
            bindings: [
                .text(nextUserName),
                .text(nextUserTitle),
                .text(nextUserBio),
                .int(nextDarkMode ? 1 : 0),
                .int(nextTimerSound ? 1 : 0),
                .int(nextVoiceEnabled ? 1 : 0),
                .int(nextDefaultServings),
                .text(nextReminderTime),
                .text(serializeJsonString(nextGoals)),
                .int(nextOnboarding ? 1 : 0),
                .text(nextActiveRecipeId),
                .int(nextActiveStepIndex),
                .text(nextGeminiApiKey),
                .text(formatIso(Date()))
            ]
        )

        return (200, ["settings": getSettings()])
    }

    private func handleGetRecipes(queryParams: [String: String]) -> (Int, [String: Any]) {
        var recipes = getAllRecipes()
        let q = (queryParams["q"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let category = (queryParams["category"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let ingredient = (queryParams["ingredient"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let favoritesOnly = queryParams["favoritesOnly"] == "true"

        if favoritesOnly {
            let favSet = Set(getFavorites())
            recipes = recipes.filter { favSet.contains(($0["id"] as? String) ?? "") }
        }
        if !category.isEmpty && category != "all" {
            recipes = recipes.filter {
                let cats = ($0["categories"] as? [String]) ?? []
                return cats.contains(category)
            }
        }
        if !ingredient.isEmpty {
            recipes = recipes.filter {
                let req = ($0["requiredIngredients"] as? [String]) ?? []
                return req.contains(ingredient)
            }
        }
        if !q.isEmpty {
            recipes = recipes.filter { r in
                let title = ((r["title"] as? String) ?? "").lowercased()
                let keywords = ((r["keywords"] as? String) ?? "").lowercased()
                let shortDesc = ((r["shortDesc"] as? String) ?? "").lowercased()
                return title.contains(q) || keywords.contains(q) || shortDesc.contains(q)
            }
        }

        return (200, ["recipes": recipes])
    }

    private func handlePostFridge(body: [String: Any]) -> (Int, [String: Any]) {
        let label = ((body["label"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let selected = (body["selected"] as? Bool) ?? true

        if label.isEmpty {
            return (400, ["error": "Vui lòng nhập tên nguyên liệu."])
        }

        let existingRows = query(
            "SELECT id, label, is_custom, selected FROM fridge_ingredients WHERE LOWER(label) = LOWER(?)",
            bindings: [.text(label)]
        )
        if let existing = existingRows.first, let existingId = existing["id"] as? String {
            let wasSelected = ((existing["selected"] as? Int) ?? 0) == 1
            if selected && !wasSelected {
                _ = execute("UPDATE fridge_ingredients SET selected = 1 WHERE id = ?", bindings: [.text(existingId)])
            }
            var item: [String: Any] = [
                "id": existingId,
                "label": (existing["label"] as? String) ?? label
            ]
            if ((existing["is_custom"] as? Int) ?? 0) == 1 {
                item["isCustom"] = true
            }
            let fridge = getFridgeState()
            return (200, [
                "item": item,
                "fridgeOptions": fridge.fridgeOptions,
                "selectedIngredients": fridge.selectedIngredients
            ])
        }

        let baseId = slugifyIngredient(label)
        var finalId = baseId
        if !query("SELECT id FROM fridge_ingredients WHERE id = ?", bindings: [.text(finalId)]).isEmpty {
            finalId = "\(baseId)-\(nowMillis())"
        }

        let maxOrder = (query("SELECT COALESCE(MAX(sort_order), 0) AS m FROM fridge_ingredients").first?["m"] as? Int) ?? 0
        _ = execute(
            """
            INSERT INTO fridge_ingredients (id, label, is_custom, selected, sort_order, created_at)
            VALUES (?, ?, 1, ?, ?, ?)
            """,
            bindings: [.text(finalId), .text(label), .int(selected ? 1 : 0), .int(maxOrder + 1), .text(formatIso(Date()))]
        )

        let fridge = getFridgeState()
        return (201, [
            "item": ["id": finalId, "label": label, "isCustom": true],
            "fridgeOptions": fridge.fridgeOptions,
            "selectedIngredients": fridge.selectedIngredients
        ])
    }

    private func handlePostCookLog(body: [String: Any]) -> (Int, [String: Any]) {
        let recipeId = ((body["recipeId"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let noteInput = ((body["note"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let ratingLabel = (body["ratingLabel"] as? String) == "Vừa miệng" ? "Vừa miệng" : "Ngon xuất sắc"

        guard let recipe = getRecipeById(recipeId) else {
            return (404, ["error": "Không tìm thấy công thức để ghi nhận."])
        }

        let recipeTitle = (recipe["title"] as? String) ?? ""
        let recipeImage = (recipe["image"] as? String) ?? ""
        let durationMinutes = intValue(recipe["durationMinutes"], default: 15)

        let now = Date()
        let nowIso = formatIso(now)
        let timeLabel = formatTodayTimeLabel(now)
        let suffix = randomSuffix(4)
        let cookId = "cook-\(nowMillis())-\(suffix)"
        let journalId = "j-\(nowMillis())-\(suffix)"

        var tags: [String] = []
        if ratingLabel == "Ngon xuất sắc" { tags.append("ngon") }
        if durationMinutes <= 15 { tags.append("nhanh") }

        let note = noteInput.isEmpty
            ? "Vừa hoàn thành món \(recipeTitle) theo hướng dẫn của Mèo Bếp Sakura!"
            : noteInput

        _ = execute("BEGIN TRANSACTION;")
        _ = execute(
            """
            INSERT INTO cook_logs (id, recipe_id, recipe_title, duration_minutes, rating_label, cooked_at, is_baseline)
            VALUES (?, ?, ?, ?, ?, ?, 0)
            """,
            bindings: [
                .text(cookId), .text(recipeId), .text(recipeTitle),
                .int(durationMinutes), .text(ratingLabel), .text(nowIso)
            ]
        )
        _ = execute(
            """
            INSERT INTO journal_entries (id, recipe_id, title, image, time_label, cooked_at, duration_minutes, rating_label, note, tags_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            bindings: [
                .text(journalId), .text(recipeId), .text(recipeTitle), .text(recipeImage),
                .text(timeLabel), .text(nowIso), .int(durationMinutes), .text(ratingLabel),
                .text(note), .text(serializeJsonString(tags))
            ]
        )
        _ = execute(
            """
            UPDATE meal_plans
            SET status = 'completed', when_label = ?
            WHERE recipe_id = ? AND status = 'planned'
            """,
            bindings: [.text(timeLabel), .text(recipeId)]
        )
        _ = execute("COMMIT;")

        let cookLog: [String: Any] = [
            "id": cookId,
            "recipeId": recipeId,
            "recipeTitle": recipeTitle,
            "durationMinutes": durationMinutes,
            "ratingLabel": ratingLabel,
            "cookedAt": nowIso
        ]
        let journalEntry: [String: Any] = [
            "id": journalId,
            "recipeId": recipeId,
            "title": recipeTitle,
            "image": recipeImage,
            "timeLabel": timeLabel,
            "cookedAt": nowIso,
            "durationMinutes": durationMinutes,
            "ratingLabel": ratingLabel,
            "note": note,
            "tags": tags
        ]

        return (201, [
            "cookLog": cookLog,
            "journalEntry": journalEntry,
            "mealPlans": getMealPlans(),
            "journalEntries": getJournalEntries(),
            "stats": computeStats(now: now)
        ])
    }

    private func handleResetStats() -> (Int, [String: Any]) {
        let now = Date()
        let cal = Calendar.current
        let weekday = cal.component(.weekday, from: now)
        let todayBarIndex = (weekday + 5) % 7
        let startOfToday = cal.startOfDay(for: now)
        let weekStart = cal.date(byAdding: .day, value: -todayBarIndex, to: startOfToday) ?? startOfToday
        let weekStartIso = formatIso(weekStart)
        let nowIso = formatIso(now)

        _ = execute("BEGIN TRANSACTION;")
        // Delete logs falling in current week (>= weekStart)
        let allLogs = query("SELECT id, cooked_at FROM cook_logs")
        for row in allLogs {
            guard let id = row["id"] as? String,
                  let cookedAtStr = row["cooked_at"] as? String else { continue }
            if let dt = parseIsoDate(cookedAtStr), dt >= weekStart {
                _ = execute("DELETE FROM cook_logs WHERE id = ?", bindings: [.text(id)])
            } else if cookedAtStr >= weekStartIso {
                _ = execute("DELETE FROM cook_logs WHERE id = ?", bindings: [.text(id)])
            }
        }
        _ = execute(
            "UPDATE user_settings SET stats_reset_at = ?, updated_at = ? WHERE id = 1",
            bindings: [.text(nowIso), .text(nowIso)]
        )
        _ = execute("COMMIT;")

        return (200, ["stats": computeStats(now: now)])
    }

    private func handlePostMealPlan(body: [String: Any]) -> (Int, [String: Any]) {
        let title = ((body["title"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let whenLabel = ((body["whenLabel"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let recipeId = ((body["recipeId"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let rawDuration = intValue(body["durationMinutes"], default: 15)
        let durationMinutes = rawDuration > 0 ? rawDuration : 15
        let deduplicate = boolValue(body["deduplicate"], default: false)
        let rawMeta = ((body["metaLabel"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let metaLabel = rawMeta.isEmpty ? "\(durationMinutes) phút • Dự kiến" : rawMeta

        if title.isEmpty || whenLabel.isEmpty || recipeId.isEmpty {
            return (400, ["error": "Vui lòng điền đầy đủ thông tin thực đơn."])
        }

        if deduplicate {
            let existingRows = query(
                """
                SELECT id, when_label, title, meta_label, status, recipe_id, duration_minutes
                FROM meal_plans
                WHERE recipe_id = ? AND when_label = ? AND status = 'planned'
                LIMIT 1
                """,
                bindings: [.text(recipeId), .text(whenLabel)]
            )
            if let existing = existingRows.first {
                let mealPlan: [String: Any] = [
                    "id": (existing["id"] as? String) ?? "",
                    "whenLabel": (existing["when_label"] as? String) ?? whenLabel,
                    "title": (existing["title"] as? String) ?? title,
                    "metaLabel": (existing["meta_label"] as? String) ?? metaLabel,
                    "status": (existing["status"] as? String) ?? "planned",
                    "recipeId": (existing["recipe_id"] as? String) ?? recipeId,
                    "durationMinutes": (existing["duration_minutes"] as? Int) ?? durationMinutes
                ]
                let mealPlans = getMealPlans()
                let stats = computeStats()
                return (200, [
                    "alreadyExists": true,
                    "mealPlan": mealPlan,
                    "mealPlans": mealPlans,
                    "savedMenusCount": stats["savedMenusCount"] ?? 0,
                    "plannedMenusCount": stats["plannedMenusCount"] ?? 0
                ])
            }
        }

        let id = "plan-\(nowMillis())-\(randomSuffix(4))"
        _ = execute(
            """
            INSERT INTO meal_plans (id, when_label, title, meta_label, status, recipe_id, duration_minutes, created_at)
            VALUES (?, ?, ?, ?, 'planned', ?, ?, ?)
            """,
            bindings: [
                .text(id), .text(whenLabel), .text(title), .text(metaLabel),
                .text(recipeId), .int(durationMinutes), .text(formatIso(Date()))
            ]
        )

        let mealPlans = getMealPlans()
        let stats = computeStats()
        return (201, [
            "alreadyExists": false,
            "mealPlan": [
                "id": id,
                "whenLabel": whenLabel,
                "title": title,
                "metaLabel": metaLabel,
                "status": "planned",
                "recipeId": recipeId,
                "durationMinutes": durationMinutes
            ],
            "mealPlans": mealPlans,
            "savedMenusCount": stats["savedMenusCount"] ?? 0,
            "plannedMenusCount": stats["plannedMenusCount"] ?? 0
        ])
    }

    private func handlePatchMealPlan(id: String, body: [String: Any]) -> (Int, [String: Any]) {
        guard let existing = query(
            "SELECT id, when_label, title, meta_label, status, recipe_id, duration_minutes FROM meal_plans WHERE id = ?",
            bindings: [.text(id)]
        ).first else {
            return (404, ["error": "Không tìm thấy lịch bữa ăn."])
        }

        let curWhen = (existing["when_label"] as? String) ?? ""
        let curTitle = (existing["title"] as? String) ?? ""
        let curMeta = (existing["meta_label"] as? String) ?? ""
        let curStatus = (existing["status"] as? String) ?? "planned"
        let curDuration = (existing["duration_minutes"] as? Int) ?? 15

        let nextWhen: String = {
            if let s = body["whenLabel"] as? String, !s.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                return s.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            return curWhen
        }()
        let nextTitle: String = {
            if let s = body["title"] as? String, !s.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                return s.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            return curTitle
        }()
        let nextMeta: String = {
            if let s = body["metaLabel"] as? String, !s.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                return s.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            return curMeta
        }()
        let nextStatus: String = {
            if let s = body["status"] as? String, (s == "completed" || s == "planned") {
                return s
            }
            return curStatus
        }()
        let nextDuration: Int = {
            if let raw = body["durationMinutes"] {
                let d = doubleValue(raw, default: 0)
                if d > 0 { return Int(d.rounded()) }
            }
            return curDuration
        }()

        _ = execute(
            """
            UPDATE meal_plans
            SET when_label = ?, title = ?, meta_label = ?, status = ?, duration_minutes = ?
            WHERE id = ?
            """,
            bindings: [.text(nextWhen), .text(nextTitle), .text(nextMeta), .text(nextStatus), .int(nextDuration), .text(id)]
        )

        let mealPlans = getMealPlans()
        let stats = computeStats()
        var response: [String: Any] = [
            "mealPlans": mealPlans,
            "savedMenusCount": stats["savedMenusCount"] ?? 0,
            "plannedMenusCount": stats["plannedMenusCount"] ?? 0
        ]
        if let updated = mealPlans.first(where: { ($0["id"] as? String) == id }) {
            response["mealPlan"] = updated
        }
        return (200, response)
    }

    private func handlePostShopping(body: [String: Any]) -> (Int, [String: Any]) {
        let name = ((body["name"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if name.isEmpty {
            return (400, ["error": "Vui lòng nhập tên món cần mua."])
        }
        let rawAmount = ((body["amount"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let amount = rawAmount.isEmpty ? "1 phần" : rawAmount
        let group = (body["group"] as? String) == "pantry" ? "pantry" : "fresh"
        let rawFridgeKey = ((body["fridgeKey"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let fridgeKey = rawFridgeKey.isEmpty ? nil : rawFridgeKey

        let id = "shop-\(nowMillis())-\(randomSuffix(4))"
        _ = execute(
            """
            INSERT INTO shopping_items (id, name, amount, item_group, checked, fridge_key, created_at)
            VALUES (?, ?, ?, ?, 0, ?, ?)
            """,
            bindings: [
                .text(id), .text(name), .text(amount), .text(group),
                fridgeKey.map { .text($0) } ?? .null, .text(formatIso(Date()))
            ]
        )

        let items = getShoppingItems()
        var response: [String: Any] = ["shoppingItems": items]
        if let item = items.first(where: { ($0["id"] as? String) == id }) {
            response["item"] = item
        }
        return (201, response)
    }

    private func handlePatchShopping(id: String, body: [String: Any]) -> (Int, [String: Any]) {
        guard let existing = query(
            "SELECT id, name, amount, item_group, checked FROM shopping_items WHERE id = ?",
            bindings: [.text(id)]
        ).first else {
            return (404, ["error": "Không tìm thấy món trong giỏ đi chợ."])
        }

        let curName = (existing["name"] as? String) ?? ""
        let curAmount = (existing["amount"] as? String) ?? "1 phần"
        let curGroup = (existing["item_group"] as? String) ?? "fresh"
        let curChecked = (existing["checked"] as? Int) ?? 0

        let nextName: String = {
            if let s = body["name"] as? String, !s.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                return s.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            return curName
        }()
        let nextAmount: String = {
            if let s = body["amount"] as? String, !s.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                return s.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            return curAmount
        }()
        let nextGroup: String = {
            if let g = body["group"] as? String, (g == "fresh" || g == "pantry") {
                return g
            }
            return curGroup
        }()
        let nextChecked = (body["checked"] as? Bool).map { $0 ? 1 : 0 } ?? curChecked

        _ = execute(
            "UPDATE shopping_items SET name = ?, amount = ?, item_group = ?, checked = ? WHERE id = ?",
            bindings: [.text(nextName), .text(nextAmount), .text(nextGroup), .int(nextChecked), .text(id)]
        )

        let items = getShoppingItems()
        var response: [String: Any] = ["shoppingItems": items]
        if let item = items.first(where: { ($0["id"] as? String) == id }) {
            response["item"] = item
        }
        return (200, response)
    }

    private func handleSyncShoppingToFridge() -> (Int, [String: Any]) {
        let checkedItems = query("SELECT id, name, fridge_key FROM shopping_items WHERE checked = 1")
        if checkedItems.isEmpty {
            let fridge = getFridgeState()
            return (200, [
                "syncedCount": 0,
                "fridgeOptions": fridge.fridgeOptions,
                "selectedIngredients": fridge.selectedIngredients,
                "shoppingItems": getShoppingItems()
            ])
        }

        let maxOrder = (query("SELECT COALESCE(MAX(sort_order), 0) AS m FROM fridge_ingredients").first?["m"] as? Int) ?? 0
        var nextOrder = maxOrder + 1
        let nowIso = formatIso(Date())

        _ = execute("BEGIN TRANSACTION;")
        for item in checkedItems {
            guard let itemId = item["id"] as? String,
                  let itemName = item["name"] as? String else { continue }
            let fridgeKey = (item["fridge_key"] as? String).flatMap { $0.isEmpty ? nil : $0 }

            if let fk = fridgeKey,
               !query("SELECT id FROM fridge_ingredients WHERE id = ?", bindings: [.text(fk)]).isEmpty {
                _ = execute("UPDATE fridge_ingredients SET selected = 1 WHERE id = ?", bindings: [.text(fk)])
                continue
            }

            if let existing = query("SELECT id FROM fridge_ingredients WHERE LOWER(label) = LOWER(?)", bindings: [.text(itemName)]).first,
               let existingId = existing["id"] as? String {
                _ = execute("UPDATE fridge_ingredients SET selected = 1 WHERE id = ?", bindings: [.text(existingId)])
                _ = execute("UPDATE shopping_items SET fridge_key = ? WHERE id = ?", bindings: [.text(existingId), .text(itemId)])
            } else {
                var newId = slugifyIngredient(itemName)
                if !query("SELECT id FROM fridge_ingredients WHERE id = ?", bindings: [.text(newId)]).isEmpty {
                    newId = "\(newId)-\(nowMillis())-\(nextOrder)"
                }
                _ = execute(
                    """
                    INSERT INTO fridge_ingredients (id, label, is_custom, selected, sort_order, created_at)
                    VALUES (?, ?, 1, 1, ?, ?)
                    """,
                    bindings: [.text(newId), .text(itemName), .int(nextOrder), .text(nowIso)]
                )
                nextOrder += 1
                _ = execute("UPDATE shopping_items SET fridge_key = ? WHERE id = ?", bindings: [.text(newId), .text(itemId)])
            }
        }
        _ = execute("COMMIT;")

        let fridge = getFridgeState()
        return (200, [
            "syncedCount": checkedItems.count,
            "fridgeOptions": fridge.fridgeOptions,
            "selectedIngredients": fridge.selectedIngredients,
            "shoppingItems": getShoppingItems()
        ])
    }

    private func handleAddMissingShopping(body: [String: Any]) -> (Int, [String: Any]) {
        let recipeId = ((body["recipeId"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard let recipe = getRecipeById(recipeId) else {
            return (404, ["error": "Không tìm thấy công thức món ăn."])
        }

        let fridge = getFridgeState()
        let selectedSet = Set(fridge.selectedIngredients)
        let ingredients = (recipe["ingredients"] as? [[String: Any]]) ?? []
        let missing = ingredients.filter { ing in
            guard let fk = ing["fridgeKey"] as? String, !fk.isEmpty else { return false }
            return !selectedSet.contains(fk)
        }

        if missing.isEmpty {
            return (200, [
                "missingCount": 0,
                "addedCount": 0,
                "shoppingItems": getShoppingItems()
            ])
        }

        let existingItems = getShoppingItems()
        let existingNames = Set(existingItems.compactMap { ($0["name"] as? String)?.lowercased() })
        let existingFridgeKeys = Set(existingItems.compactMap { $0["fridgeKey"] as? String }.filter { !$0.isEmpty })

        var addedCount = 0
        let nowIso = formatIso(Date())
        let ts = nowMillis()

        _ = execute("BEGIN TRANSACTION;")
        for (idx, m) in missing.enumerated() {
            let name = (m["name"] as? String) ?? ""
            let fk = m["fridgeKey"] as? String
            if existingNames.contains(name.lowercased()) || (fk != nil && existingFridgeKeys.contains(fk!)) {
                continue
            }
            let amountVal = formatAmount(m["amount"])
            let unit = (m["unit"] as? String) ?? ""
            let amountText = "\(amountVal) \(unit)".trimmingCharacters(in: .whitespaces)
            let itemId = "shop-missing-\(ts)-\(idx)"
            _ = execute(
                """
                INSERT INTO shopping_items (id, name, amount, item_group, checked, fridge_key, created_at)
                VALUES (?, ?, ?, 'fresh', 0, ?, ?)
                """,
                bindings: [
                    .text(itemId), .text(name), .text(amountText),
                    fk.map { .text($0) } ?? .null, .text(nowIso)
                ]
            )
            addedCount += 1
        }
        _ = execute("COMMIT;")

        return (200, [
            "missingCount": missing.count,
            "addedCount": addedCount,
            "shoppingItems": getShoppingItems()
        ])
    }

    private func handlePostJournal(body: [String: Any]) -> (Int, [String: Any]) {
        let rawRecipeId = ((body["recipeId"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let recipeId = rawRecipeId.isEmpty ? "tamagoyaki" : rawRecipeId
        let recipe = getRecipeById(recipeId)

        let rawTitle = ((body["title"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let title = !rawTitle.isEmpty ? rawTitle : ((recipe?["title"] as? String) ?? "Món cơm nhà")

        let rawImage = ((body["image"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let image = !rawImage.isEmpty ? rawImage : ((recipe?["image"] as? String) ?? "")

        let bodyDuration = intValue(body["durationMinutes"], default: 0)
        let durationMinutes = bodyDuration > 0 ? bodyDuration : intValue(recipe?["durationMinutes"], default: 15)
        let ratingLabel = (body["ratingLabel"] as? String) == "Vừa miệng" ? "Vừa miệng" : "Ngon xuất sắc"
        let note = ((body["note"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)

        if note.isEmpty {
            return (400, ["error": "Vui lòng nhập ghi chú nhật ký nấu ăn."])
        }

        let now = Date()
        let rawTimeLabel = ((body["timeLabel"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let timeLabel = rawTimeLabel.isEmpty ? formatTodayTimeLabel(now) : rawTimeLabel

        let tags: [String]
        if let rawTags = body["tags"] as? [Any] {
            tags = rawTags.compactMap { $0 as? String }.filter { $0 == "ngon" || $0 == "nhanh" }
        } else {
            var derived: [String] = []
            if ratingLabel == "Ngon xuất sắc" { derived.append("ngon") }
            if durationMinutes <= 15 { derived.append("nhanh") }
            tags = derived
        }

        let id = "j-\(nowMillis())-\(randomSuffix(4))"
        let resolvedRecipeId = (recipe?["id"] as? String) ?? recipeId
        _ = execute(
            """
            INSERT INTO journal_entries (id, recipe_id, title, image, time_label, cooked_at, duration_minutes, rating_label, note, tags_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            bindings: [
                .text(id), .text(resolvedRecipeId), .text(title), .text(image),
                .text(timeLabel), .text(formatIso(now)), .int(durationMinutes),
                .text(ratingLabel), .text(note), .text(serializeJsonString(tags))
            ]
        )

        let entries = getJournalEntries()
        var response: [String: Any] = ["journalEntries": entries]
        if let entry = entries.first(where: { ($0["id"] as? String) == id }) {
            response["journalEntry"] = entry
        }
        return (201, response)
    }

    private func handlePatchJournal(id: String, body: [String: Any]) -> (Int, [String: Any]) {
        guard let existing = query(
            "SELECT id, duration_minutes, rating_label, note, tags_json FROM journal_entries WHERE id = ?",
            bindings: [.text(id)]
        ).first else {
            return (404, ["error": "Không tìm thấy nhật ký món ăn."])
        }

        let curDuration = (existing["duration_minutes"] as? Int) ?? 15
        let curRating = (existing["rating_label"] as? String) ?? "Ngon xuất sắc"
        let curNote = (existing["note"] as? String) ?? ""
        let curTags = parseJsonArray((existing["tags_json"] as? String) ?? "[]").compactMap { $0 as? String }

        let nextRating: String = {
            if let r = body["ratingLabel"] as? String, (r == "Ngon xuất sắc" || r == "Vừa miệng") {
                return r
            }
            return curRating
        }()
        let nextNote: String = {
            if let n = body["note"] as? String, !n.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                return n.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            return curNote
        }()

        let nextTags: [String]
        if let rawTags = body["tags"] as? [Any] {
            nextTags = rawTags.compactMap { $0 as? String }.filter { $0 == "ngon" || $0 == "nhanh" }
        } else if body["ratingLabel"] != nil {
            var derived: [String] = []
            if nextRating == "Ngon xuất sắc" { derived.append("ngon") }
            if curDuration <= 15 { derived.append("nhanh") }
            nextTags = derived
        } else {
            nextTags = curTags
        }

        _ = execute(
            "UPDATE journal_entries SET rating_label = ?, note = ?, tags_json = ? WHERE id = ?",
            bindings: [.text(nextRating), .text(nextNote), .text(serializeJsonString(nextTags)), .text(id)]
        )

        let entries = getJournalEntries()
        var response: [String: Any] = ["journalEntries": entries]
        if let entry = entries.first(where: { ($0["id"] as? String) == id }) {
            response["journalEntry"] = entry
        }
        return (200, response)
    }

    private func handleAnswerQuiz(id: String, body: [String: Any]) -> (Int, [String: Any]) {
        let quizzes = getQuizzes()
        guard let quiz = quizzes.first(where: { ($0["id"] as? String) == id }) else {
            return (404, ["error": "Không tìm thấy câu hỏi kiểm tra."])
        }

        let options = (quiz["options"] as? [[String: Any]]) ?? []
        let optionIndex = intValue(body["optionIndex"], default: -1)
        if optionIndex < 0 || optionIndex >= options.count {
            return (400, ["error": "Lựa chọn câu trả lời không hợp lệ."])
        }

        let isCorrect = boolValue(options[optionIndex]["isCorrect"], default: false)
        _ = execute(
            """
            UPDATE quizzes
            SET selected_option_index = ?, answered_correct = ?, answered_at = ?
            WHERE id = ?
            """,
            bindings: [.int(optionIndex), .int(isCorrect ? 1 : 0), .text(formatIso(Date())), .text(id)]
        )

        let updatedQuizzes = getQuizzes()
        let updatedQuiz = updatedQuizzes.first(where: { ($0["id"] as? String) == id }) ?? quiz
        let feedback = isCorrect
            ? ((updatedQuiz["correctFeedback"] as? String) ?? "")
            : ((updatedQuiz["wrongFeedback"] as? String) ?? "")

        return (200, [
            "quiz": updatedQuiz,
            "isCorrect": isCorrect,
            "feedback": feedback,
            "quizAnsweredCorrect": updatedQuizzes.contains { ($0["answeredCorrect"] as? Bool) == true },
            "quizzes": updatedQuizzes
        ])
    }

    // MARK: - AI Chat (Gemini REST + Offline Fallback)

    private func handleAiChat(
        body: [String: Any],
        completion: @escaping (_ status: Int, _ jsonString: String) -> Void
    ) {
        let rawMessage = (body["message"] as? String) ?? ""
        let trimmedMessage = rawMessage.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmedMessage.isEmpty {
            completion(400, serializeJsonString(["error": "Vui lòng nhập câu hỏi cho Mèo Bếp nhé!"]))
            return
        }

        let activeRecipeTitle = (body["activeRecipeTitle"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        let activeStepText = (body["activeStepText"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        let requestFridge = (body["fridgeIngredients"] as? [Any])?.compactMap { $0 as? String } ?? []
        let requestHistory = (body["history"] as? [[String: Any]]) ?? []

        struct ChatContextSnapshot {
            let apiKey: String
            let userMsgId: String
            let userMsgDict: [String: Any]
            let recentHistory: [[String: Any]]
            let systemInstruction: String
            let selectedFridgeLabels: [String]
            let recipes: [[String: Any]]
        }

        let snapshot: ChatContextSnapshot = queue.sync {
            let apiKey = getGeminiApiKeyLocked()
            let dbMessages = getAiMessages().filter { ($0["isError"] as? Bool) != true }
            let sourceHistory = requestHistory.isEmpty ? dbMessages : requestHistory
            let recent = sourceHistory.suffix(6).compactMap { item -> [String: Any]? in
                guard let role = item["role"] as? String,
                      (role == "user" || role == "model"),
                      let text = item["text"] as? String else { return nil }
                let clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !clean.isEmpty else { return nil }
                return ["role": role, "text": clean]
            }

            // Read selected fridge ingredient labels from SQLite
            let fridgeRows = query("SELECT label FROM fridge_ingredients WHERE selected = 1 ORDER BY sort_order ASC")
            let dbFridgeLabels = fridgeRows.compactMap { $0["label"] as? String }
            let effectiveFridge = requestFridge.isEmpty ? dbFridgeLabels : requestFridge

            let allRecipes = getAllRecipes()

            var contextParts: [String] = []
            if let title = activeRecipeTitle, !title.isEmpty {
                contextParts.append("Món người dùng đang xem/nấu: \(title).")
            }
            if let step = activeStepText, !step.isEmpty {
                contextParts.append("Bước hiện tại: \(step).")
            }
            if !effectiveFridge.isEmpty {
                contextParts.append("Nguyên liệu sẵn có trong tủ lạnh: \(effectiveFridge.joined(separator: ", ")).")
            }

            let sysParts = [
                "Bạn là Mèo Bếp Sakura dễ thương, ấm áp và kiên nhẫn, chuyên hướng dẫn người mới tập nấu cơm nhà.",
                "Hãy trả lời bằng tiếng Việt tự nhiên, gần gũi, rõ ràng, tối đa 2-4 câu ngắn gọn để người dùng dễ nghe khi tay đang bận nấu.",
                "Không dùng ký hiệu markdown phức tạp hay danh sách dài dòng. Đưa ra mẹo thực tế, an toàn và dễ thay thế nguyên liệu.",
                contextParts.isEmpty ? "" : "Bối cảnh bếp hiện tại: \(contextParts.joined(separator: " "))"
            ].filter { !$0.isEmpty }.joined(separator: " ")

            // Save user message immediately in SQLite
            let ts = nowMillis()
            let userMsgId = "u-\(ts)-\(randomSuffix(3))"
            let userTime = formatIso(Date())
            _ = execute(
                "INSERT INTO ai_messages (id, role, text, is_error, created_at) VALUES (?, 'user', ?, 0, ?)",
                bindings: [.text(userMsgId), .text(trimmedMessage), .text(userTime)]
            )

            return ChatContextSnapshot(
                apiKey: apiKey,
                userMsgId: userMsgId,
                userMsgDict: ["id": userMsgId, "role": "user", "text": trimmedMessage],
                recentHistory: recent,
                systemInstruction: sysParts,
                selectedFridgeLabels: effectiveFridge,
                recipes: allRecipes
            )
        }

        let finalizeReply: (String) -> Void = { [weak self] replyText in
            guard let self = self else { return }
            let cleanReply = replyText.trimmingCharacters(in: .whitespacesAndNewlines)
            let resultJson: String = self.queue.sync {
                let modelMsgId = "m-\(self.nowMillis() + 1)-\(self.randomSuffix(3))"
                let modelTime = self.formatIso(Date(timeIntervalSinceNow: 0.001))
                _ = self.execute(
                    "INSERT INTO ai_messages (id, role, text, is_error, created_at) VALUES (?, 'model', ?, 0, ?)",
                    bindings: [.text(modelMsgId), .text(cleanReply), .text(modelTime)]
                )
                let modelMsgDict: [String: Any] = [
                    "id": modelMsgId,
                    "role": "model",
                    "text": cleanReply
                ]
                let messages = self.getAiMessages()
                return self.serializeJsonString([
                    "reply": cleanReply,
                    "userMessage": snapshot.userMsgDict,
                    "modelMessage": modelMsgDict,
                    "messages": messages
                ])
            }
            completion(200, resultJson)
        }

        if snapshot.apiKey.isEmpty {
            let offline = generateOfflineCookingReply(
                question: trimmedMessage,
                activeRecipeTitle: activeRecipeTitle,
                activeStepText: activeStepText,
                fridgeLabels: snapshot.selectedFridgeLabels,
                recipes: snapshot.recipes
            )
            finalizeReply(offline)
            return
        }

        // Call Gemini REST API asynchronously
        let encodedKey = snapshot.apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? snapshot.apiKey
        guard let url = URL(string: "https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=\(encodedKey)") else {
            let offline = generateOfflineCookingReply(
                question: trimmedMessage,
                activeRecipeTitle: activeRecipeTitle,
                activeStepText: activeStepText,
                fridgeLabels: snapshot.selectedFridgeLabels,
                recipes: snapshot.recipes
            )
            finalizeReply(offline)
            return
        }

        var contents: [[String: Any]] = snapshot.recentHistory.map { item in
            [
                "role": (item["role"] as? String) ?? "user",
                "parts": [["text": (item["text"] as? String) ?? ""]]
            ]
        }
        contents.append([
            "role": "user",
            "parts": [["text": trimmedMessage]]
        ])

        let requestBody: [String: Any] = [
            "systemInstruction": [
                "parts": [["text": snapshot.systemInstruction]]
            ],
            "contents": contents
        ]

        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.timeoutInterval = 20
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = serializeJsonData(requestBody)

        URLSession.shared.dataTask(with: request) { [weak self] data, response, error in
            guard let self = self else { return }
            if error == nil,
               let httpResponse = response as? HTTPURLResponse,
               (200...299).contains(httpResponse.statusCode),
               let data = data,
               let json = try? JSONSerialization.jsonObject(with: data, options: []) as? [String: Any],
               let candidates = json["candidates"] as? [[String: Any]],
               let firstCandidate = candidates.first,
               let content = firstCandidate["content"] as? [String: Any],
               let parts = content["parts"] as? [[String: Any]] {
                let text = parts
                    .compactMap { $0["text"] as? String }
                    .joined(separator: " ")
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                if !text.isEmpty {
                    finalizeReply(text)
                    return
                }
            }

            // Network failure or API error: gracefully respond offline with real SQLite kitchen context
            let offline = self.generateOfflineCookingReply(
                question: trimmedMessage,
                activeRecipeTitle: activeRecipeTitle,
                activeStepText: activeStepText,
                fridgeLabels: snapshot.selectedFridgeLabels,
                recipes: snapshot.recipes
            )
            finalizeReply(offline)
        }.resume()
    }

    private func generateOfflineCookingReply(
        question: String,
        activeRecipeTitle: String?,
        activeStepText: String?,
        fridgeLabels: [String],
        recipes: [[String: Any]]
    ) -> String {
        let normalizedQ = normalizeSearchText(question)
        let selectedIds = Set(queue.sync { getFridgeState().selectedIngredients })

        // 1. Check if the user is asking about a specific recipe in SQLite
        for recipe in recipes {
            let title = (recipe["title"] as? String) ?? ""
            let keywords = (recipe["keywords"] as? String) ?? ""
            let normTitle = normalizeSearchText(title)
            if !normTitle.isEmpty && (normalizedQ.contains(normTitle) || normTitle.split(separator: " ").filter({ $0.count > 2 }).allSatisfy({ normalizedQ.contains(String($0)) })) {
                let mins = intValue(recipe["durationMinutes"], default: 15)
                let tip = (recipe["catTip"] as? String) ?? ""
                return "Meo! Món \(title) chỉ mất khoảng \(mins) phút thôi nè. \(tip)"
            }
            if !keywords.isEmpty && normalizedQ.contains("tamagoyaki") && keywords.contains("tamagoyaki") {
                let tip = (recipe["catTip"] as? String) ?? ""
                return "Meo! Với \(title), bạn nhớ: \(tip)"
            }
        }

        // 2. Ingredient substitution questions
        if normalizedQ.contains("thay") || normalizedQ.contains("khong co") || normalizedQ.contains("thieu") || normalizedQ.contains("het ") {
            if normalizedQ.contains("nuoc mam") || normalizedQ.contains("mam") {
                return "Meo! Nếu hết nước mắm, bạn có thể thay bằng nước tương hoặc chút muối cộng 1/2 thìa đường để giữ vị đậm đà nhé. Nêm từ từ lúc gần tắt bếp sẽ thơm dịu hơn nhiều!"
            }
            if normalizedQ.contains("hanh la") || normalizedQ.contains("hanh") {
                return "Meo! Không có hành lá bạn dùng tạm chút hành tây thái nhỏ hoặc tỏi băm phi thơm cũng rất dậy mùi. Món vẫn ngon lành mà không mất vị cơm nhà đâu!"
            }
            if normalizedQ.contains("mat ong") {
                return "Meo! Nếu hết mật ong, bạn thay bằng 1 thìa đường nâu hoặc đường trắng pha chút nước tương để tạo độ sánh và màu vàng óng nhé. Nhớ hạ lửa nhỏ lúc rưới sốt kẻo cháy!"
            }
            if normalizedQ.contains("dau phu") {
                return "Meo! Thiếu đậu phụ bạn có thể thay bằng trứng rán cắt miếng hoặc nấm đùi gà áp chảo cũng rất hợp sốt cà chua nhé."
            }
            return "Meo! Khi thiếu nguyên liệu phụ như hành lá hay mật ong, bạn có thể thay bằng tỏi phi hoặc chút đường đều ổn áp lắm. Bạn đang thiếu món gì cứ nói tên để Mèo gợi ý cách thay nhé!"
        }

        // 3. Seasoning / rescue questions
        if normalizedQ.contains("man") || normalizedQ.contains("nhat") || normalizedQ.contains("nem") || normalizedQ.contains("gia vi") {
            return "Meo! Mẹo cứu món lỡ tay hơi mặn là thêm 2-3 thìa nước lọc ấm hoặc vài lát cà chua đun nhẹ 1 phút để dịu vị. Còn với món kho xào cơ bản, cứ nhớ công thức 1-1-1: 1 mắm, 1 đường, 1 nước lọc là chuẩn vị ngay!"
        }

        // 4. Fire / timer / current step questions
        if normalizedQ.contains("lua") || normalizedQ.contains("chay") || normalizedQ.contains("khet") || normalizedQ.contains("bao lau") || normalizedQ.contains("buoc") {
            if let title = activeRecipeTitle, !title.isEmpty {
                let stepHint = activeStepText.flatMap { $0.isEmpty ? nil : "Ở bước \"\($0)\", " } ?? ""
                return "Meo! Khi nấu \(title), \(stepHint)bạn cứ giữ lửa nhỏ vừa để thức ăn chín đều từ từ mà không bị cháy xém mặt ngoài nhé. Nếu thấy chảo hơi nóng quá, nhấc chảo khỏi bếp vài giây là ổn ngay!"
            }
            return "Meo! Nguyên tắc vàng cho người mới là chiên trứng hoặc áp chảo luôn dùng lửa nhỏ vừa, còn xào rau thì dùng lửa vừa lớn để rau xanh giòn không ra nước nhé!"
        }

        // 5. What to cook / fridge suggestions
        if normalizedQ.contains("nau gi") || normalizedQ.contains("an gi") || normalizedQ.contains("goi y") || normalizedQ.contains("tu lanh") || normalizedQ.contains("mon nao") {
            let readyRecipes = recipes.filter { r in
                let req = (r["requiredIngredients"] as? [String]) ?? []
                return !req.isEmpty && req.allSatisfy { selectedIds.contains($0) }
            }
            let fridgeSummary = fridgeLabels.isEmpty ? "tủ lạnh nhà bạn" : fridgeLabels.prefix(4).joined(separator: ", ")
            if let first = readyRecipes.first {
                let firstTitle = (first["title"] as? String) ?? "Trứng cuộn kiểu Nhật"
                let mins = intValue(first["durationMinutes"], default: 12)
                if readyRecipes.count > 1, let secondTitle = readyRecipes[1]["title"] as? String {
                    return "Meo! Với \(fridgeSummary) đang có sẵn, bạn nấu ngay \(firstTitle) (\(mins) phút) hoặc \(secondTitle) là chuẩn bài luôn! Bạn muốn Mèo mở hướng dẫn món nào?"
                }
                return "Meo! Với \(fridgeSummary) sẵn trong tủ lạnh, bạn đủ nguyên liệu làm món \(firstTitle) chỉ trong \(mins) phút rồi nè!"
            }
            if let fallback = recipes.first, let fallbackTitle = fallback["title"] as? String {
                return "Meo! Hôm nay thử làm \(fallbackTitle) nhanh gọn xem sao nhé! Nếu thiếu nguyên liệu nào bạn có thể thêm vào Giỏ đi chợ ngay trong chi tiết món."
            }
        }

        // 6. Contextual default reply
        if let title = activeRecipeTitle, !title.isEmpty {
            if let step = activeStepText, !step.isEmpty {
                return "Meo! Mèo Bếp đang đồng hành cùng bạn nấu món \(title) ở bước \"\(step)\". Bạn cứ giữ lửa vừa phải, làm từ từ và hỏi Mèo ngay nếu cần thay nguyên liệu hay chỉnh lửa nhé!"
            }
            return "Meo! Bạn đang xem món \(title) đó, món này làm rất nhẹ nhàng thôi! Nếu cần Mèo nhắc mẹo canh lửa hay thay gia vị thì cứ nhắn hoặc bấm micro hỏi nhé."
        }

        let readyTitle = recipes.first { r in
            let req = (r["requiredIngredients"] as? [String]) ?? []
            return !req.isEmpty && req.allSatisfy { selectedIds.contains($0) }
        }?["title"] as? String

        if let readyTitle = readyTitle {
            return "Meo! Hiện tại tủ lạnh bạn đang đủ nguyên liệu nấu \(readyTitle) rất nhanh gọn. Bạn muốn hỏi về canh lửa, nêm gia vị hay gợi ý bữa tối cứ hỏi Mèo Bếp nhé!"
        }
        return "Meo! Mèo Bếp Sakura luôn sẵn sàng hỗ trợ bạn nấu cơm nhà dưới 15 phút. Bạn cứ hỏi về cách canh lửa, nêm gia vị 1-1-1 hoặc chọn món theo tủ lạnh nhé!"
    }

    // MARK: - Queries & Stats

    private func getGeminiApiKeyLocked() -> String {
        let rows = query("SELECT gemini_api_key FROM user_settings WHERE id = 1")
        return (rows.first?["gemini_api_key"] as? String) ?? ""
    }

    private func getSettings() -> [String: Any] {
        let rows = query(
            """
            SELECT user_name, user_title, user_bio, dark_mode, timer_sound, voice_enabled,
                   default_servings, daily_reminder_time, goals_json, has_completed_onboarding,
                   active_recipe_id, active_step_index, gemini_api_key
            FROM user_settings WHERE id = 1
            """
        )
        guard let r = rows.first else {
            return [
                "userName": "Minh Anh",
                "userTitle": "Mèo Tập Sự",
                "userBio": "Yêu thích các món cơm nhà nhanh gọn dưới 15 phút.",
                "darkMode": false,
                "timerSound": true,
                "voiceEnabled": true,
                "defaultServings": 1,
                "dailyReminderTime": "18:00",
                "goals": ["Mới tập nấu"],
                "hasCompletedOnboarding": false,
                "activeRecipeId": "tamagoyaki",
                "activeStepIndex": 0,
                "geminiApiKey": ""
            ]
        }

        let goals = parseJsonArray((r["goals_json"] as? String) ?? "[]").compactMap { $0 as? String }
        return [
            "userName": (r["user_name"] as? String) ?? "Minh Anh",
            "userTitle": (r["user_title"] as? String) ?? "Mèo Tập Sự",
            "userBio": (r["user_bio"] as? String) ?? "",
            "darkMode": ((r["dark_mode"] as? Int) ?? 0) != 0,
            "timerSound": ((r["timer_sound"] as? Int) ?? 1) != 0,
            "voiceEnabled": ((r["voice_enabled"] as? Int) ?? 1) != 0,
            "defaultServings": (r["default_servings"] as? Int) ?? 1,
            "dailyReminderTime": (r["daily_reminder_time"] as? String) ?? "18:00",
            "goals": goals,
            "hasCompletedOnboarding": ((r["has_completed_onboarding"] as? Int) ?? 0) != 0,
            "activeRecipeId": (r["active_recipe_id"] as? String) ?? "tamagoyaki",
            "activeStepIndex": (r["active_step_index"] as? Int) ?? 0,
            "geminiApiKey": (r["gemini_api_key"] as? String) ?? ""
        ]
    }

    private func getAllRecipes() -> [[String: Any]] {
        let rows = query(
            """
            SELECT id, title, image, duration_minutes, difficulty, categories_json,
                   keywords, required_ingredients_json, short_desc, cat_tip,
                   default_cook_count, ingredients_json, steps_json
            FROM recipes ORDER BY sort_order ASC, id ASC
            """
        )
        return rows.map(mapRecipeRow)
    }

    private func getRecipeById(_ id: String) -> [String: Any]? {
        let rows = query(
            """
            SELECT id, title, image, duration_minutes, difficulty, categories_json,
                   keywords, required_ingredients_json, short_desc, cat_tip,
                   default_cook_count, ingredients_json, steps_json
            FROM recipes WHERE id = ?
            """,
            bindings: [.text(id)]
        )
        return rows.first.map(mapRecipeRow)
    }

    private func mapRecipeRow(_ r: [String: Any]) -> [String: Any] {
        return [
            "id": (r["id"] as? String) ?? "",
            "title": (r["title"] as? String) ?? "",
            "image": (r["image"] as? String) ?? "",
            "durationMinutes": (r["duration_minutes"] as? Int) ?? 15,
            "difficulty": (r["difficulty"] as? String) ?? "Siêu dễ",
            "categories": parseJsonArray((r["categories_json"] as? String) ?? "[]"),
            "keywords": (r["keywords"] as? String) ?? "",
            "requiredIngredients": parseJsonArray((r["required_ingredients_json"] as? String) ?? "[]"),
            "shortDesc": (r["short_desc"] as? String) ?? "",
            "catTip": (r["cat_tip"] as? String) ?? "",
            "defaultCookCount": (r["default_cook_count"] as? Int) ?? 0,
            "ingredients": parseJsonArray((r["ingredients_json"] as? String) ?? "[]"),
            "steps": parseJsonArray((r["steps_json"] as? String) ?? "[]")
        ]
    }

    private func getFridgeState() -> (fridgeOptions: [[String: Any]], selectedIngredients: [String]) {
        let rows = query(
            "SELECT id, label, is_custom, selected FROM fridge_ingredients ORDER BY sort_order ASC, created_at ASC"
        )
        var options: [[String: Any]] = []
        var selected: [String] = []
        for row in rows {
            let id = (row["id"] as? String) ?? ""
            let label = (row["label"] as? String) ?? ""
            var obj: [String: Any] = ["id": id, "label": label]
            if ((row["is_custom"] as? Int) ?? 0) == 1 {
                obj["isCustom"] = true
            }
            options.append(obj)
            if ((row["selected"] as? Int) ?? 0) == 1 {
                selected.append(id)
            }
        }
        return (options, selected)
    }

    private func getFavorites() -> [String] {
        let rows = query("SELECT recipe_id FROM favorites ORDER BY created_at ASC")
        return rows.compactMap { $0["recipe_id"] as? String }
    }

    private func getShoppingItems() -> [[String: Any]] {
        let rows = query(
            "SELECT id, name, amount, item_group, checked, fridge_key FROM shopping_items ORDER BY created_at ASC, rowid ASC"
        )
        return rows.map { r in
            var obj: [String: Any] = [
                "id": (r["id"] as? String) ?? "",
                "name": (r["name"] as? String) ?? "",
                "amount": (r["amount"] as? String) ?? "1 phần",
                "group": (r["item_group"] as? String) ?? "fresh",
                "checked": ((r["checked"] as? Int) ?? 0) != 0
            ]
            if let fk = r["fridge_key"] as? String, !fk.isEmpty {
                obj["fridgeKey"] = fk
            }
            return obj
        }
    }

    private func getMealPlans() -> [[String: Any]] {
        let rows = query(
            "SELECT id, when_label, title, meta_label, status, recipe_id, duration_minutes FROM meal_plans ORDER BY created_at DESC, rowid ASC"
        )
        return rows.map { r in
            [
                "id": (r["id"] as? String) ?? "",
                "whenLabel": (r["when_label"] as? String) ?? "",
                "title": (r["title"] as? String) ?? "",
                "metaLabel": (r["meta_label"] as? String) ?? "",
                "status": (r["status"] as? String) ?? "planned",
                "recipeId": (r["recipe_id"] as? String) ?? "",
                "durationMinutes": (r["duration_minutes"] as? Int) ?? 15
            ]
        }
    }

    private func getJournalEntries(tag: String? = nil, searchQuery: String? = nil) -> [[String: Any]] {
        let rows = query(
            """
            SELECT id, recipe_id, title, image, time_label, cooked_at, duration_minutes, rating_label, note, tags_json
            FROM journal_entries ORDER BY cooked_at DESC, rowid DESC
            """
        )
        var entries: [[String: Any]] = rows.map { r in
            let tags = parseJsonArray((r["tags_json"] as? String) ?? "[]").compactMap { $0 as? String }
            return [
                "id": (r["id"] as? String) ?? "",
                "recipeId": (r["recipe_id"] as? String) ?? "",
                "title": (r["title"] as? String) ?? "",
                "image": (r["image"] as? String) ?? "",
                "timeLabel": (r["time_label"] as? String) ?? "",
                "cookedAt": (r["cooked_at"] as? String) ?? "",
                "durationMinutes": (r["duration_minutes"] as? Int) ?? 15,
                "ratingLabel": (r["rating_label"] as? String) ?? "Ngon xuất sắc",
                "note": (r["note"] as? String) ?? "",
                "tags": tags
            ]
        }

        if let tag = tag, (tag == "ngon" || tag == "nhanh") {
            entries = entries.filter { (($0["tags"] as? [String]) ?? []).contains(tag) }
        }
        if let q = searchQuery?.trimmingCharacters(in: .whitespacesAndNewlines), !q.isEmpty {
            let lower = q.lowercased()
            entries = entries.filter { e in
                let title = ((e["title"] as? String) ?? "").lowercased()
                let note = ((e["note"] as? String) ?? "").lowercased()
                return title.contains(lower) || note.contains(lower)
            }
        }
        return entries
    }

    private func getSkills() -> [[String: Any]] {
        let rows = query(
            "SELECT id, title, desc, duration_label, icon, accent_bg, accent_text, done FROM skills ORDER BY sort_order ASC"
        )
        return rows.map { r in
            [
                "id": (r["id"] as? String) ?? "",
                "title": (r["title"] as? String) ?? "",
                "desc": (r["desc"] as? String) ?? "",
                "durationLabel": (r["duration_label"] as? String) ?? "",
                "icon": (r["icon"] as? String) ?? "",
                "accentBg": (r["accent_bg"] as? String) ?? "",
                "accentText": (r["accent_text"] as? String) ?? "",
                "done": ((r["done"] as? Int) ?? 0) != 0
            ]
        }
    }

    private func getQuizzes() -> [[String: Any]] {
        let rows = query(
            """
            SELECT id, question, options_json, correct_feedback, wrong_feedback,
                   selected_option_index, answered_correct
            FROM quizzes ORDER BY sort_order ASC
            """
        )
        return rows.map { r in
            let selectedOpt: Any = (r["selected_option_index"] as? Int) ?? NSNull()
            return [
                "id": (r["id"] as? String) ?? "",
                "question": (r["question"] as? String) ?? "",
                "options": parseJsonArray((r["options_json"] as? String) ?? "[]"),
                "correctFeedback": (r["correct_feedback"] as? String) ?? "",
                "wrongFeedback": (r["wrong_feedback"] as? String) ?? "",
                "selectedOptionIndex": selectedOpt,
                "answeredCorrect": ((r["answered_correct"] as? Int) ?? 0) != 0
            ]
        }
    }

    private func getAiMessages() -> [[String: Any]] {
        let rows = query("SELECT id, role, text, is_error FROM ai_messages ORDER BY created_at ASC, rowid ASC")
        return rows.map { r in
            var obj: [String: Any] = [
                "id": (r["id"] as? String) ?? "",
                "role": (r["role"] as? String) ?? "model",
                "text": (r["text"] as? String) ?? ""
            ]
            if ((r["is_error"] as? Int) ?? 0) != 0 {
                obj["isError"] = true
            }
            return obj
        }
    }

    private func computeStats(now: Date = Date()) -> [String: Any] {
        let allLogs = query(
            "SELECT id, recipe_id, recipe_title, duration_minutes, rating_label, cooked_at FROM cook_logs ORDER BY cooked_at DESC"
        )
        let resetStr = query("SELECT stats_reset_at FROM user_settings WHERE id = 1").first?["stats_reset_at"] as? String
        let statsResetAt = resetStr.flatMap { parseIsoDate($0) }

        var cookCounts: [String: Int] = [:]
        for r in query("SELECT id FROM recipes") {
            if let id = r["id"] as? String {
                cookCounts[id] = 0
            }
        }
        for log in allLogs {
            if let rid = log["recipe_id"] as? String {
                cookCounts[rid] = (cookCounts[rid] ?? 0) + 1
            }
        }

        let cal = Calendar.current
        let weekday = cal.component(.weekday, from: now) // 1=Sun, 2=Mon .. 7=Sat
        let todayBarIndex = (weekday + 5) % 7 // 0=Mon .. 6=Sun

        let todayStart = cal.startOfDay(for: now)
        let weekStart = cal.date(byAdding: .day, value: -todayBarIndex, to: todayStart) ?? todayStart
        let weekEnd = cal.date(byAdding: .day, value: 7, to: weekStart) ?? todayStart
        let prevWeekStart = cal.date(byAdding: .day, value: -7, to: weekStart) ?? todayStart

        let nowComps = cal.dateComponents([.year, .month], from: now)
        let monthStart = cal.date(from: nowComps) ?? todayStart
        let nextMonthStart = cal.date(byAdding: .month, value: 1, to: monthStart) ?? todayStart

        var weekLogs: [[String: Any]] = []
        var prevWeekLogs: [[String: Any]] = []
        var monthLogs: [[String: Any]] = []
        var weeklyBarCounts = [0, 0, 0, 0, 0, 0, 0]
        var monthWeekBars = [0, 0, 0, 0]
        var streakDateKeys = Set<String>()

        struct MonthBucket {
            let year: Int
            let month: Int
            let label: String
            var count: Int
        }
        var allMonthBuckets: [MonthBucket] = []
        for offset in stride(from: 3, through: 0, by: -1) {
            let mDate = cal.date(byAdding: .month, value: -offset, to: monthStart) ?? monthStart
            let y = cal.component(.year, from: mDate)
            let m = cal.component(.month, from: mDate)
            allMonthBuckets.append(MonthBucket(year: y, month: m, label: "T\(m)", count: 0))
        }

        for log in allLogs {
            guard let cookedAtStr = log["cooked_at"] as? String,
                  let dt = parseIsoDate(cookedAtStr) else { continue }

            if statsResetAt == nil || dt >= statsResetAt! {
                streakDateKeys.insert(toLocalDateKey(dt, calendar: cal))
            }

            if dt >= weekStart && dt < weekEnd {
                weekLogs.append(log)
                let logWeekday = cal.component(.weekday, from: dt)
                let dayIdx = (logWeekday + 5) % 7
                if dayIdx >= 0 && dayIdx < 7 {
                    weeklyBarCounts[dayIdx] += 1
                }
            } else if dt >= prevWeekStart && dt < weekStart {
                prevWeekLogs.append(log)
            }

            if dt >= monthStart && dt < nextMonthStart {
                monthLogs.append(log)
                let dayOfMonth = cal.component(.day, from: dt)
                let weekBucket = min(3, max(0, (dayOfMonth - 1) / 7))
                monthWeekBars[weekBucket] += 1
            }

            let logYear = cal.component(.year, from: dt)
            let logMonth = cal.component(.month, from: dt)
            if let idx = allMonthBuckets.firstIndex(where: { $0.year == logYear && $0.month == logMonth }) {
                allMonthBuckets[idx].count += 1
            }
        }

        // Consecutive day streak ending today (or yesterday if nothing cooked today yet)
        var streakDays = 0
        var cursor = cal.date(bySettingHour: 12, minute: 0, second: 0, of: now) ?? now
        if !streakDateKeys.contains(toLocalDateKey(cursor, calendar: cal)) {
            cursor = cal.date(byAdding: .day, value: -1, to: cursor) ?? cursor
        }
        while streakDateKeys.contains(toLocalDateKey(cursor, calendar: cal)) {
            streakDays += 1
            cursor = cal.date(byAdding: .day, value: -1, to: cursor) ?? cursor
        }

        let weekSummary = summarizeLogs(weekLogs)
        let monthSummary = summarizeLogs(monthLogs)
        let allSummary = summarizeLogs(allLogs)

        let prevWeekCount = prevWeekLogs.count
        let prevPeriodDiffPercent: Int
        if prevWeekCount > 0 {
            prevPeriodDiffPercent = Int((Double(weekSummary.dishes - prevWeekCount) / Double(prevWeekCount) * 100.0).rounded())
        } else {
            prevPeriodDiffPercent = weekSummary.dishes > 0 ? 100 : 0
        }

        let mealCountsRow = query(
            """
            SELECT
              COUNT(*) AS total_count,
              SUM(CASE WHEN status = 'planned' THEN 1 ELSE 0 END) AS planned_count
            FROM meal_plans
            """
        ).first
        let savedMenusCount = (mealCountsRow?["total_count"] as? Int) ?? 0
        let plannedMenusCount = (mealCountsRow?["planned_count"] as? Int) ?? 0
        let currentMonth = cal.component(.month, from: now)

        return [
            "cookCounts": cookCounts,
            "totalCookedMonth": monthSummary.dishes,
            "totalCookedAll": allSummary.dishes,
            "weeklyBarCounts": weeklyBarCounts,
            "todayBarIndex": todayBarIndex,
            "streakDays": streakDays,
            "savedMenusCount": savedMenusCount,
            "plannedMenusCount": plannedMenusCount,
            "currentMonthLabel": "Tháng \(currentMonth)",
            "weeklyGoalTarget": 5,
            "periods": [
                "week": [
                    "dishes": weekSummary.dishes,
                    "minutes": weekSummary.minutes,
                    "fastDishes": weekSummary.fastDishes,
                    "fastSharePercent": weekSummary.fastSharePercent,
                    "bars": weeklyBarCounts,
                    "barLabels": ["T2", "T3", "T4", "T5", "T6", "T7", "CN"],
                    "prevPeriodDiffPercent": prevPeriodDiffPercent
                ],
                "month": [
                    "dishes": monthSummary.dishes,
                    "minutes": monthSummary.minutes,
                    "fastDishes": monthSummary.fastDishes,
                    "fastSharePercent": monthSummary.fastSharePercent,
                    "bars": monthWeekBars,
                    "barLabels": ["Tuần 1", "Tuần 2", "Tuần 3", "Tuần 4"]
                ],
                "all": [
                    "dishes": allSummary.dishes,
                    "minutes": allSummary.minutes,
                    "fastDishes": allSummary.fastDishes,
                    "fastSharePercent": allSummary.fastSharePercent,
                    "bars": allMonthBuckets.map { $0.count },
                    "barLabels": allMonthBuckets.map { $0.label }
                ]
            ]
        ]
    }

    private func summarizeLogs(_ logs: [[String: Any]]) -> (dishes: Int, minutes: Int, fastDishes: Int, fastSharePercent: Int) {
        let dishes = logs.count
        var minutes = 0
        var fastDishes = 0
        for l in logs {
            let d = intValue(l["duration_minutes"], default: 0)
            minutes += d
            if d <= 15 { fastDishes += 1 }
        }
        let fastSharePercent = dishes > 0 ? Int((Double(fastDishes) / Double(dishes) * 100.0).rounded()) : 0
        return (dishes, minutes, fastDishes, fastSharePercent)
    }

    // MARK: - SQLite Low-Level Helpers

    @discardableResult
    private func execute(_ sql: String, bindings: [SQLiteBindValue] = []) -> Bool {
        guard let db = db else { return false }
        var stmt: OpaquePointer?
        if sqlite3_prepare_v2(db, sql, -1, &stmt, nil) != SQLITE_OK {
            return false
        }
        defer { sqlite3_finalize(stmt) }
        bind(bindings, to: stmt)
        let rc = sqlite3_step(stmt)
        return rc == SQLITE_DONE || rc == SQLITE_ROW
    }

    private func executeWithChanges(_ sql: String, bindings: [SQLiteBindValue] = []) -> Int {
        guard let db = db else { return 0 }
        guard execute(sql, bindings: bindings) else { return 0 }
        return Int(sqlite3_changes(db))
    }

    private func query(_ sql: String, bindings: [SQLiteBindValue] = []) -> [[String: Any]] {
        guard let db = db else { return [] }
        var stmt: OpaquePointer?
        if sqlite3_prepare_v2(db, sql, -1, &stmt, nil) != SQLITE_OK {
            return []
        }
        defer { sqlite3_finalize(stmt) }
        bind(bindings, to: stmt)

        var rows: [[String: Any]] = []
        let colCount = Int(sqlite3_column_count(stmt))
        while sqlite3_step(stmt) == SQLITE_ROW {
            var row: [String: Any] = [:]
            for idx in 0..<colCount {
                let colIdx = Int32(idx)
                guard let namePtr = sqlite3_column_name(stmt, colIdx) else { continue }
                let colName = String(cString: namePtr)
                let colType = sqlite3_column_type(stmt, colIdx)
                switch colType {
                case SQLITE_INTEGER:
                    row[colName] = Int(sqlite3_column_int64(stmt, colIdx))
                case SQLITE_FLOAT:
                    row[colName] = Double(sqlite3_column_double(stmt, colIdx))
                case SQLITE_TEXT:
                    if let cStr = sqlite3_column_text(stmt, colIdx) {
                        row[colName] = String(cString: cStr)
                    } else {
                        row[colName] = ""
                    }
                case SQLITE_NULL:
                    row[colName] = NSNull()
                default:
                    row[colName] = NSNull()
                }
            }
            rows.append(row)
        }
        return rows
    }

    private func bind(_ values: [SQLiteBindValue], to stmt: OpaquePointer?) {
        for (i, val) in values.enumerated() {
            let idx = Int32(i + 1)
            switch val {
            case .text(let s):
                sqlite3_bind_text(stmt, idx, s, -1, SQLITE_TRANSIENT_DESTRUCTOR)
            case .int(let n):
                sqlite3_bind_int64(stmt, idx, Int64(n))
            case .int64(let n):
                sqlite3_bind_int64(stmt, idx, n)
            case .double(let d):
                sqlite3_bind_double(stmt, idx, d)
            case .null:
                sqlite3_bind_null(stmt, idx)
            }
        }
    }

    // MARK: - Formatting & Parsing Helpers

    private func parseRequestUrl(_ rawPath: String) -> (path: String, query: [String: String]) {
        let normalized = rawPath.hasPrefix("/") ? rawPath : "/\(rawPath)"
        guard let components = URLComponents(string: "app://localhost\(normalized)") else {
            let stripped = normalized.split(separator: "?", maxSplits: 1).first.map(String.init) ?? normalized
            return (stripped, [:])
        }
        var queryMap: [String: String] = [:]
        for item in components.queryItems ?? [] {
            if let value = item.value {
                queryMap[item.name] = value
            }
        }
        let path = components.path.isEmpty ? "/" : components.path
        return (path, queryMap)
    }

    private func parseJsonObject(_ jsonString: String?) -> [String: Any] {
        guard let str = jsonString,
              !str.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              let data = str.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data, options: []) as? [String: Any]
        else {
            return [:]
        }
        return obj
    }

    private func parseJsonArray(_ jsonString: String) -> [Any] {
        guard let data = jsonString.data(using: .utf8),
              let arr = try? JSONSerialization.jsonObject(with: data, options: []) as? [Any]
        else {
            return []
        }
        return arr
    }

    private func serializeJsonData(_ obj: Any) -> Data {
        guard JSONSerialization.isValidJSONObject(obj),
              let data = try? JSONSerialization.data(withJSONObject: obj, options: []) else {
            return Data("{}".utf8)
        }
        return data
    }

    private func serializeJsonString(_ obj: Any) -> String {
        let data = serializeJsonData(obj)
        return String(data: data, encoding: .utf8) ?? "{}"
    }

    private func formatIso(_ date: Date) -> String {
        return isoFormatterWithFractional.string(from: date)
    }

    private func parseIsoDate(_ str: String) -> Date? {
        return isoFormatterWithFractional.date(from: str) ?? isoFormatterBasic.date(from: str)
    }

    private func isoDaysAgo(base: Date, daysAgo: Int, hour: Int, minute: Int) -> String {
        let cal = Calendar.current
        let shifted = cal.date(byAdding: .day, value: -daysAgo, to: base) ?? base
        let atTime = cal.date(bySettingHour: hour, minute: minute, second: 0, of: shifted) ?? shifted
        return formatIso(atTime)
    }

    private func toLocalDateKey(_ date: Date, calendar: Calendar) -> String {
        let y = calendar.component(.year, from: date)
        let m = calendar.component(.month, from: date)
        let d = calendar.component(.day, from: date)
        return String(format: "%04d-%02d-%02d", y, m, d)
    }

    private func formatTodayTimeLabel(_ date: Date) -> String {
        let cal = Calendar.current
        let hh = cal.component(.hour, from: date)
        let mm = cal.component(.minute, from: date)
        return String(format: "Hôm nay • %02d:%02d", hh, mm)
    }

    private func matchesReminderFormat(_ time: String) -> Bool {
        let parts = time.split(separator: ":", omittingEmptySubsequences: false)
        guard parts.count == 2, parts[0].count == 2, parts[1].count == 2 else { return false }
        guard let h = Int(parts[0]), let m = Int(parts[1]) else { return false }
        return (0...23).contains(h) && (0...59).contains(m)
    }

    private func normalizeSearchText(_ text: String) -> String {
        let lowered = text.lowercased()
            .replacingOccurrences(of: "đ", with: "d")
        return lowered.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .current)
    }

    private func slugifyIngredient(_ label: String) -> String {
        let folded = normalizeSearchText(label)
        var slug = ""
        var lastWasHyphen = false
        for scalar in folded.unicodeScalars {
            let v = scalar.value
            if (v >= 97 && v <= 122) || (v >= 48 && v <= 57) {
                slug.append(Character(scalar))
                lastWasHyphen = false
            } else if !lastWasHyphen && !slug.isEmpty {
                slug.append("-")
                lastWasHyphen = true
            }
        }
        while slug.hasSuffix("-") { slug.removeLast() }
        return slug.isEmpty ? "custom-\(nowMillis())" : slug
    }

    private func nowMillis() -> Int64 {
        return Int64(Date().timeIntervalSince1970 * 1000.0)
    }

    private func randomSuffix(_ length: Int) -> String {
        let chars = Array("abcdefghijklmnopqrstuvwxyz0123456789")
        var out = ""
        for _ in 0..<length {
            if let ch = chars.randomElement() {
                out.append(ch)
            }
        }
        return out
    }

    private func intValue(_ val: Any?, default fallback: Int) -> Int {
        if let n = val as? Int { return n }
        if let n = val as? Int64 { return Int(n) }
        if let d = val as? Double, d.isFinite { return Int(d) }
        if let s = val as? String, let n = Int(s) { return n }
        return fallback
    }

    private func doubleValue(_ val: Any?, default fallback: Double) -> Double {
        if let d = val as? Double, d.isFinite { return d }
        if let n = val as? Int { return Double(n) }
        if let s = val as? String, let d = Double(s), d.isFinite { return d }
        return fallback
    }

    private func boolValue(_ val: Any?, default fallback: Bool) -> Bool {
        if let b = val as? Bool { return b }
        if let n = val as? Int { return n != 0 }
        return fallback
    }

    private func formatAmount(_ val: Any?) -> String {
        if let n = val as? Int { return "\(n)" }
        if let d = val as? Double, d.isFinite {
            if d.rounded() == d { return "\(Int(d))" }
            return "\(d)"
        }
        if let s = val as? String { return s }
        return "1"
    }

    // MARK: - Minimal Safe Fallback Seed Data (only used if WebBundle/seed_data.json is missing)

    private func fallbackRecipes() -> [[String: Any]] {
        return [
            [
                "id": "tamagoyaki",
                "title": "Trứng cuộn kiểu Nhật",
                "image": "",
                "durationMinutes": 10,
                "difficulty": "Siêu dễ",
                "categories": ["trung"],
                "keywords": "trung cuon nhat hanh la tamagoyaki",
                "requiredIngredients": ["trung", "hanh-la"],
                "shortDesc": "Chỉ cần đánh đều trứng với chút hành lá, đổ chảo lửa nhỏ và cuộn nhẹ.",
                "catTip": "Giữ lửa nhỏ vừa để lớp trứng chín mềm, cuộn vào không bị rách nhé!",
                "defaultCookCount": 3,
                "ingredients": [
                    ["name": "Trứng gà", "amount": 3, "unit": "quả", "fridgeKey": "trung"],
                    ["name": "Hành lá thái nhỏ", "amount": 2, "unit": "nhánh", "fridgeKey": "hanh-la"],
                    ["name": "Nước lọc", "amount": 1, "unit": "thìa"],
                    ["name": "Hạt nêm", "amount": 0.5, "unit": "thìa"]
                ],
                "steps": [
                    [
                        "badge": "Chuẩn bị",
                        "durationLabel": "2 phút",
                        "seconds": 120,
                        "shortTitle": "Đánh đều trứng",
                        "title": "Đánh đều trứng với hành lá",
                        "desc": "Đập 3 quả trứng vào bát, thêm 1 thìa nước lọc, 1/2 thìa hạt nêm và hành lá thái nhỏ rồi khuấy nhẹ tay.",
                        "tip": "Mẹo của Mèo: Khuấy nhẹ để trứng không bị nổi bọt quá nhiều nhé!"
                    ],
                    [
                        "badge": "Hoàn thành",
                        "durationLabel": "5 phút",
                        "seconds": 300,
                        "shortTitle": "Cuộn tròn",
                        "title": "Đổ trứng mỏng & cuộn tròn",
                        "desc": "Làm nóng chảo lửa nhỏ, đổ từng lớp trứng mỏng và cuộn nhẹ từ mép chảo rồi cắt khoanh vừa ăn.",
                        "tip": "Mẹo của Mèo: Giữ lửa nhỏ giúp mặt trứng mịn vàng!"
                    ]
                ]
            ],
            [
                "id": "tomato-egg",
                "title": "Canh trứng cà chua",
                "image": "",
                "durationMinutes": 12,
                "difficulty": "Siêu dễ",
                "categories": ["canh", "trung"],
                "keywords": "canh trung ca chua hanh la may",
                "requiredIngredients": ["trung", "ca-chua", "hanh-la"],
                "shortDesc": "Xào mềm cà chua, thêm nước sôi rồi rót trứng đánh tan tạo vân mây.",
                "catTip": "Đổ trứng theo vòng tròn từ từ khi nước sôi lăn tăn để tạo vân mây đẹp mắt!",
                "defaultCookCount": 5,
                "ingredients": [
                    ["name": "Trứng gà", "amount": 2, "unit": "quả", "fridgeKey": "trung"],
                    ["name": "Cà chua chín", "amount": 2, "unit": "quả", "fridgeKey": "ca-chua"],
                    ["name": "Hành lá thái khúc", "amount": 2, "unit": "nhánh", "fridgeKey": "hanh-la"]
                ],
                "steps": [
                    [
                        "badge": "Chuẩn bị",
                        "durationLabel": "3 phút",
                        "seconds": 180,
                        "shortTitle": "Cắt cà chua & đánh trứng",
                        "title": "Thái múi cau cà chua & đánh tan trứng",
                        "desc": "Rửa sạch cà chua bổ múi cau, đánh tan 2 quả trứng gà trong bát nhỏ với chút xíu muối.",
                        "tip": "Mẹo của Mèo: Khép ngón tay kiểu bàn chân mèo khi thái cà chua cho an toàn nhé!"
                    ]
                ]
            ],
            [
                "id": "fried-rice",
                "title": "Cơm chiên trứng hành",
                "image": "",
                "durationMinutes": 15,
                "difficulty": "Dễ làm",
                "categories": ["com", "trung"],
                "keywords": "com chien trung hanh com nguoi rang",
                "requiredIngredients": ["com", "trung", "hanh-la"],
                "shortDesc": "Trộn cơm nguội với lòng đỏ trứng trước khi rang giúp hạt cơm tơi vàng.",
                "catTip": "Dùng cơm để qua đêm trong tủ lạnh và trộn trước với trứng sẽ giúp hạt cơm săn tơi!",
                "defaultCookCount": 4,
                "ingredients": [
                    ["name": "Cơm nguội tơi", "amount": 1, "unit": "bát tô", "fridgeKey": "com"],
                    ["name": "Trứng gà", "amount": 2, "unit": "quả", "fridgeKey": "trung"],
                    ["name": "Hành lá thái nhỏ", "amount": 3, "unit": "nhánh", "fridgeKey": "hanh-la"]
                ],
                "steps": [
                    [
                        "badge": "Chuẩn bị",
                        "durationLabel": "3 phút",
                        "seconds": 180,
                        "shortTitle": "Trộn cơm với trứng",
                        "title": "Áo đều cơm nguội với trứng gà",
                        "desc": "Bóp tơi cơm nguội, đập 1 quả trứng vào trộn đều đến khi từng hạt cơm phủ màu vàng óng.",
                        "tip": "Mẹo của Mèo: Cách này giúp cơm chiên vàng ươm từng hạt mà không bị bết dính!"
                    ]
                ]
            ]
        ]
    }

    private func fallbackFridgeIngredients() -> [[String: Any]] {
        return [
            ["id": "trung", "label": "Trứng gà"],
            ["id": "ca-chua", "label": "Cà chua"],
            ["id": "com", "label": "Cơm nguội"],
            ["id": "hanh-la", "label": "Hành lá"],
            ["id": "dau-phu", "label": "Đậu phụ"],
            ["id": "thit-bam", "label": "Thịt băm"],
            ["id": "uc-ga", "label": "Ức gà"]
        ]
    }

    private func fallbackShoppingItems() -> [[String: Any]] {
        return [
            ["id": "shop-1", "name": "Đậu phụ non", "amount": "2 bìa", "group": "fresh", "checked": false, "fridgeKey": "dau-phu"],
            ["id": "shop-2", "name": "Thịt nạc băm", "amount": "200g", "group": "fresh", "checked": false, "fridgeKey": "thit-bam"],
            ["id": "shop-3", "name": "Hành lá & ngò rí", "amount": "1 bó", "group": "fresh", "checked": true, "fridgeKey": "hanh-la"],
            ["id": "shop-4", "name": "Nước mắm nhĩ", "amount": "1 chai", "group": "pantry", "checked": false]
        ]
    }

    private func fallbackMealPlans() -> [[String: Any]] {
        return [
            [
                "id": "plan-1",
                "whenLabel": "Hôm nay • Bữa tối",
                "title": "Cơm chiên & Canh trứng",
                "metaLabel": "25 phút • 2 món",
                "status": "completed",
                "recipeId": "fried-rice",
                "durationMinutes": 25
            ],
            [
                "id": "plan-2",
                "whenLabel": "Thứ 7 • Dự kiến",
                "title": "Canh trứng cà chua",
                "metaLabel": "12 phút • Đủ nguyên liệu",
                "status": "planned",
                "recipeId": "tomato-egg",
                "durationMinutes": 12
            ]
        ]
    }

    private func fallbackCookLogs() -> [[String: Any]] {
        return [
            ["recipeId": "tamagoyaki", "daysAgo": 0, "hour": 18],
            ["recipeId": "tomato-egg", "daysAgo": 1, "hour": 12],
            ["recipeId": "fried-rice", "daysAgo": 2, "hour": 19],
            ["recipeId": "tomato-egg", "daysAgo": 3, "hour": 12]
        ]
    }

    private func fallbackJournalEntries() -> [[String: Any]] {
        return [
            [
                "id": "j-1",
                "recipeId": "tamagoyaki",
                "title": "Trứng cuộn kiểu Nhật",
                "image": "",
                "timeLabel": "Hôm nay • 18:40",
                "durationMinutes": 10,
                "ratingLabel": "Ngon xuất sắc",
                "note": "Lần đầu cuộn trứng mà không bị rách! Để lửa nhỏ đúng như mẹo của Mèo Bếp hiệu quả thật.",
                "tags": ["ngon", "nhanh"]
            ]
        ]
    }

    private func fallbackSkills() -> [[String: Any]] {
        return [
            [
                "id": "skill-1",
                "title": "Canh lửa chảo chuẩn",
                "desc": "Lửa nhỏ để chiên trứng mềm không cháy; lửa vừa để xào rau giữ màu xanh giòn.",
                "durationLabel": "2 phút",
                "icon": "local_fire_department",
                "accentBg": "bg-light-surface-container dark:bg-dark-surface-container",
                "accentText": "text-warm-honey",
                "done": true
            ],
            [
                "id": "skill-2",
                "title": "Nêm gia vị 1-1-1",
                "desc": "Công thức dễ nhớ: 1 thìa nước mắm + 1 thìa đường + 1 thìa nước lọc cho món kho xào.",
                "durationLabel": "2 phút",
                "icon": "soup_kitchen",
                "accentBg": "bg-sakura-petal dark:bg-dark-secondary-container",
                "accentText": "text-light-primary dark:text-dark-primary",
                "done": true
            ]
        ]
    }

    private func fallbackQuizzes() -> [[String: Any]] {
        return [
            [
                "id": "quiz-1",
                "question": "Khi chiên trứng cuộn để không bị cháy, nên để lửa mức nào?",
                "options": [
                    ["label": "Lửa nhỏ vừa", "isCorrect": true],
                    ["label": "Lửa lớn nhất", "isCorrect": false]
                ],
                "correctFeedback": "Chính xác! Lửa nhỏ giúp trứng chín đều và vàng đẹp.",
                "wrongFeedback": "Suýt đúng rồi! Thử chọn lửa nhỏ vừa để trứng không bị cháy nhé."
            ]
        ]
    }
}
