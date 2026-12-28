import Foundation
import HealthKit
import WebKit

// iOS 16+ host adapter. Only register this handler in the bundled app web view.
@available(iOS 16.0, *)
@MainActor
final class HealthKitReader: NSObject, WKScriptMessageHandlerWithReply {
    private let store = HKHealthStore()
    private var reviewed = Set<String>()
    private enum Problem: Error { case invalid }
    private let allowed = Set(["workouts", "steps", "distance", "sleep"])

    func userContentController(_ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage,
        replyHandler: @escaping (Any?, String?) -> Void) {
        let origin = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, origin.protocol == "capacitor", origin.host == "localhost",
              let parameters = message.body as? [String: Any],
              let method = parameters["method"] as? String else {
            replyHandler(nil, "Invalid caller")
            return
        }
        let available = HKHealthStore.isHealthDataAvailable()
        if method == "available" { replyHandler(available, nil); return }
        guard available, let raw = parameters["scopes"] as? [String], !raw.isEmpty,
              Set(raw).isSubset(of: allowed) else { replyHandler(nil, "Unavailable"); return }
        let scopes = Set(raw)
        Task { @MainActor in
            do {
                switch method {
                case "requestRead":
                    reviewed.removeAll()
                    var types = Set<HKObjectType>()
                    if scopes.contains("workouts") { types.insert(HKObjectType.workoutType()) }
                    if scopes.contains("steps") { types.insert(HKQuantityType(.stepCount)) }
                    if scopes.contains("distance") { types.insert(HKQuantityType(.distanceWalkingRunning)) }
                    if scopes.contains("sleep") { types.insert(HKCategoryType(.sleepAnalysis)) }
                    try await store.requestAuthorization(toShare: [], read: types)
                    // Completion does not imply the user granted read permission.
                    reviewed = scopes
                    replyHandler(true, nil)
                case "read":
                    guard scopes == reviewed, let start = parameters["from"] as? Double,
                          let end = parameters["through"] as? Double, start.isFinite, end.isFinite,
                          end > start, end - start <= 30 * 86400000,
                          end <= Date().timeIntervalSince1970 * 1000 + 1000,
                          start >= (Date().timeIntervalSince1970 - 31 * 86400) * 1000 else {
                        throw Problem.invalid
                    }
                    reviewed.removeAll()
                    let result = try await snapshot(scopes, Date(timeIntervalSince1970:start/1000),
                                                    Date(timeIntervalSince1970:end/1000))
                    replyHandler(result, nil)
                default: throw Problem.invalid
                }
            } catch { replyHandler(nil, "Health data unavailable") }
        }
    }

    private func samples(_ type: HKSampleType, _ predicate: NSPredicate) async throws -> [HKSample] {
        try await withCheckedThrowingContinuation { continuation in
            store.execute(HKSampleQuery(sampleType:type, predicate:predicate, limit:HKObjectQueryNoLimit,
                                        sortDescriptors:nil) { _, rows, error in
                if let error { continuation.resume(throwing:error) }
                else { continuation.resume(returning:rows ?? []) }
            })
        }
    }

    private func daily(_ type: HKQuantityType, _ unit: HKUnit, _ from: Date, _ through: Date,
                       _ calendar: Calendar) async throws -> [Date:Double] {
        let predicate = HKQuery.predicateForSamples(withStart:from, end:through)
        return try await withCheckedThrowingContinuation { continuation in
            let query = HKStatisticsCollectionQuery(quantityType:type, quantitySamplePredicate:predicate,
                options:.cumulativeSum, anchorDate:calendar.startOfDay(for:from),
                intervalComponents:DateComponents(day:1))
            query.initialResultsHandler = { _, collection, error in
                if let error { continuation.resume(throwing:error); return }
                var sums = [Date:Double]()
                collection?.enumerateStatistics(from:from, to:through) { item, _ in
                    if let amount = item.sumQuantity() { sums[item.startDate] = amount.doubleValue(for:unit) }
                }
                continuation.resume(returning:sums)
            }
            store.execute(query)
        }
    }

    private func snapshot(_ scopes: Set<String>, _ from: Date, _ through: Date) async throws -> [String:Any] {
        var workouts = [[String:Any]]()
        var days = [Date:[String:Double]]()
        let calendar = Calendar.current
        if scopes.contains("workouts") {
            let filter = HKQuery.predicateForSamples(withStart:from,end:through,options:[.strictStartDate,.strictEndDate])
            for case let w as HKWorkout in try await samples(HKObjectType.workoutType(),filter) where w.duration >= 1 {
                workouts.append(["uuid":w.uuid.uuidString, "started":floor(w.startDate.timeIntervalSince1970*1000),
                                 "ended":floor(w.endDate.timeIntervalSince1970*1000), "seconds":floor(w.duration)])
            }
        }
        if scopes.contains("steps") {
            for (date, count) in try await daily(HKQuantityType(.stepCount), .count(), from, through, calendar) {
                days[date, default:[:]]["steps"] = count.rounded()
            }
        }
        if scopes.contains("distance") {
            for (date, meters) in try await daily(HKQuantityType(.distanceWalkingRunning), .meter(), from, through, calendar) {
                days[date, default:[:]]["distanceMeters"] = meters
            }
        }
        if scopes.contains("sleep") {
            let filter = HKQuery.predicateForSamples(withStart:from,end:through)
            let asleep = Set([HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue,
                              HKCategoryValueSleepAnalysis.asleepCore.rawValue,
                              HKCategoryValueSleepAnalysis.asleepDeep.rawValue,
                              HKCategoryValueSleepAnalysis.asleepREM.rawValue])
            let rows = try await samples(HKCategoryType(.sleepAnalysis),filter)
            var covered = from
            for case let row as HKCategorySample in rows.sorted(by: { $0.startDate < $1.startDate }) where asleep.contains(row.value) {
                var cursor = max(row.startDate,covered)
                let end = min(row.endDate,through)
                while cursor < end {
                    let key = calendar.startOfDay(for:cursor)
                    guard let next = calendar.date(byAdding:.day,value:1,to:key), next > cursor else {throw Problem.invalid}
                    let limit = min(end,next)
                    days[key,default:[:]]["sleepMinutes",default:0] += limit.timeIntervalSince(cursor)/60
                    cursor = limit
                }
                covered = max(covered,end)
            }
        }
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier:"en_US_POSIX")
        formatter.calendar = Calendar(identifier:.gregorian)
        formatter.timeZone = calendar.timeZone
        formatter.dateFormat = "yyyy-MM-dd"
        let summaries = days.map { date, values -> [String:Any] in
            var row: [String:Any] = values
            row["date"] = formatter.string(from:date)
            return row
        }
        return ["workouts":workouts,"days":summaries]
    }
}
