import Foundation
import SwiftData
import UserNotifications
import ExpenseCore

/// Sends the monthly limit alerts as local notifications. Nothing leaves the phone.
@MainActor
enum LimitNotifier {
    static func requestPermission() async {
        _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])
    }

    /// Call after any expense is added or changed.
    static func checkAndNotify(context: ModelContext, now: Date = .now) async {
        guard let alerts = try? LimitStore(context: context).dueAlerts(now: now), !alerts.isEmpty else { return }
        let center = UNUserNotificationCenter.current()
        for alert in alerts {
            let content = UNMutableNotificationContent()
            content.title = alert.title
            content.body = alert.body
            content.sound = .default
            content.threadIdentifier = "spending-limit"
            let request = UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil)
            try? await center.add(request)
        }
    }
}
