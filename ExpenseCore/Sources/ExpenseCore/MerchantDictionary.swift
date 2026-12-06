import Foundation

/// A bundled list of common UK merchants with their category.
public struct MerchantDictionary: Sendable {
    public struct Entry: Codable, Sendable, Equatable {
        public let name: String
        public let category: String
        public let patterns: [String]
    }

    public struct Match: Sendable, Equatable {
        public let name: String
        public let category: String
    }

    /// (pattern as space-separated words, entry index), longest pattern first.
    private let patterns: [(words: [Substring], entry: Int)]
    public let entries: [Entry]

    public init(entries: [Entry]) {
        self.entries = entries
        var list: [(words: [Substring], entry: Int)] = []
        for (index, entry) in entries.enumerated() {
            for pattern in entry.patterns {
                let words = MerchantNameCleaner.matchKey(pattern).split(separator: " ")
                if !words.isEmpty { list.append((words, index)) }
            }
        }
        // Longer patterns win: "UBER EATS" before "UBER", "AMAZON FRESH" before "AMAZON".
        patterns = list.sorted { lhs, rhs in
            let l = lhs.words.joined(separator: " ").count
            let r = rhs.words.joined(separator: " ").count
            return l != r ? l > r : lhs.entry < rhs.entry
        }
    }

    /// The dictionary bundled with the app (Resources/uk_merchants.json).
    public static let bundled: MerchantDictionary = {
        guard let url = Bundle.module.url(forResource: "uk_merchants", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let entries = try? JSONDecoder().decode([Entry].self, from: data) else {
            assertionFailure("uk_merchants.json missing or invalid")
            return MerchantDictionary(entries: [])
        }
        return MerchantDictionary(entries: entries)
    }()

    /// Finds the merchant whose pattern appears as whole words in the raw text.
    public func match(_ raw: String) -> Match? {
        let words = MerchantNameCleaner.matchKey(raw).split(separator: " ")
        guard !words.isEmpty else { return nil }
        for pattern in patterns where Self.contains(words, pattern.words) {
            let entry = entries[pattern.entry]
            return Match(name: entry.name, category: entry.category)
        }
        return nil
    }

    private static func contains(_ words: [Substring], _ pattern: [Substring]) -> Bool {
        guard pattern.count <= words.count else { return false }
        for start in 0...(words.count - pattern.count) where words[start] == pattern[0] {
            if Array(words[start..<(start + pattern.count)]) == pattern { return true }
        }
        return false
    }
}
