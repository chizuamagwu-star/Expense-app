import Foundation

/// Turns raw card-statement merchant text into a readable name.
/// "TESCO STORES 3021" → "Tesco Stores" is avoided: store words, numbers,
/// processor prefixes and place names are removed, giving "Tesco".
public enum MerchantNameCleaner {
    /// Payment processor prefixes that come before the real merchant name.
    static let processorPrefixes = [
        "SQ *", "SQ*", "SUMUP *", "SUMUP*", "SUMUP  *", "IZ *", "IZ*", "ZETTLE_*", "ZETTLE *",
        "PAYPAL *", "PAYPAL*", "PP*", "SP *", "SP*", "CRV*", "WWW.", "TST* ", "TST*", "GOOGLE *", "APPLE PAY *"
    ]

    /// Words that describe the business form or place, not the name.
    static let noiseWords: Set<String> = [
        "STORES", "STORE", "SUPERSTORE", "EXPRESS", "METRO", "EXTRA", "LOCAL",
        "LTD", "LIMITED", "PLC", "LLP", "INC", "CO", "UK", "GB", "GBR", "LONDON", "CONTACTLESS",
        "SF", "SSF", "PFS", "CD", "POS", "CARD", "PAYMENT", "PURCHASE", "VIS", "VISA", "DEBIT"
    ]

    /// Normalised form for matching: uppercase, punctuation as spaces, single spaces.
    public static func matchKey(_ raw: String) -> String {
        var text = raw.uppercased()
        for prefix in processorPrefixes where text.hasPrefix(prefix) {
            text.removeFirst(prefix.count)
            break
        }
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "&'"))
        let scalars = text.unicodeScalars.map { allowed.contains($0) ? Character($0) : " " }
        return String(scalars).split(separator: " ").joined(separator: " ")
    }

    /// A readable display name, e.g. "PRET A MANGER 0123 LONDON" → "Pret A Manger".
    public static func clean(_ raw: String) -> String {
        let words = matchKey(raw)
            .replacingOccurrences(of: "'", with: "")
            .split(separator: " ")
            .map(String.init)
            .filter { word in !word.contains(where: \.isNumber) }
        // Drop noise words, but never every word.
        let kept = words.filter { !noiseWords.contains($0) }
        let chosen = kept.isEmpty ? words : kept
        guard !chosen.isEmpty else { return raw.trimmingCharacters(in: .whitespacesAndNewlines) }
        return chosen.map(titleCase).joined(separator: " ")
    }

    private static func titleCase(_ word: String) -> String {
        if word == "&" { return word }
        if word.count <= 2 && word != "A" { return word } // initials such as "M&S" pieces, "TK"
        return word.prefix(1) + word.dropFirst().lowercased()
    }
}
