import SwiftUI
import WebKit
import CoreLocation
import UserNotifications
import UIKit

extension Notification.Name {
    static let gridironGuideOpenWidgetGame = Notification.Name(
        "GridironGuide.openWidgetGame"
    )
}

enum WidgetDeepLinkRouter {
    static let pendingGameIDKey = "GridironGuide.pendingWidgetGameID"

    static func handle(_ url: URL) {
        guard url.scheme?.lowercased() == "gridironguide" else {
            return
        }

        if url.host?.lowercased() == "game",
           let gameID = url.pathComponents
            .dropFirst()
            .first?
            .removingPercentEncoding,
           !gameID.isEmpty {
            UserDefaults.standard.set(
                gameID,
                forKey: pendingGameIDKey
            )
        }

        NotificationCenter.default.post(
            name: .gridironGuideOpenWidgetGame,
            object: nil
        )
    }
}

struct WebView: UIViewRepresentable {

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    class Coordinator: NSObject,
                       WKScriptMessageHandler,
                       CLLocationManagerDelegate,
                       WKNavigationDelegate,
                       UNUserNotificationCenterDelegate {

        private let locationManager = CLLocationManager()
        private weak var webView: WKWebView?
        // v1.0.5: Keep one native weekly-waiver bridge for this WebView.
        private let waiverReminderBridge = GridironWaiverReminderBridge()
        private let pendingWaiverRouteKey = "GridironGuide.pendingWaiverNotificationRoute"
        private var waiverRouteInFlight = false
        private var resumeObserver: NSObjectProtocol?
        private var widgetDeepLinkObserver: NSObjectProtocol?
        private var locationRequestInFlight = false

        private let cachedLatitudeKey = "GridironGuide.cachedLatitude"
        private let cachedLongitudeKey = "GridironGuide.cachedLongitude"
        private let cachedLocationDateKey = "GridironGuide.cachedLocationDate"
        private let cachedLocationMaxAge: TimeInterval = 6 * 60 * 60

        // Provider-specific native app schemes.
        // Keep only schemes we have evidence for and verify them on real hardware.
        private let providerAppURLs: [String: String] = [
            "prime": "aiv://",
            "peacock": "peacock://",
            "espn": "sportscenter://",
            "paramount": "paramountplus://",
            "fox": "foxone://",
            "hulu": "hulu://",
            "nflnetwork": "nfl://",
            "nflplus": "nfl://",
            "directv": "dfw://",
            "netflix": "nflx://",
            "youtubetv": "youtubetv://",
            "sundayticket": "youtubetv://"
        ]

        override init() {
            super.init()
            locationManager.delegate = self
            UNUserNotificationCenter.current().delegate = self
            // TV-market detection does not need turn-by-turn GPS precision.
            locationManager.desiredAccuracy = kCLLocationAccuracyThreeKilometers

            resumeObserver = NotificationCenter.default.addObserver(
                forName: UIApplication.didBecomeActiveNotification,
                object: nil,
                queue: .main
            ) { [weak self] _ in
                self?.notifyWebAppDidResume()
            }

            widgetDeepLinkObserver = NotificationCenter.default.addObserver(
                forName: .gridironGuideOpenWidgetGame,
                object: nil,
                queue: .main
            ) { [weak self] _ in
                self?.openPendingWidgetGame()
            }
        }

        deinit {
            if let resumeObserver {
                NotificationCenter.default.removeObserver(resumeObserver)
            }
            if let widgetDeepLinkObserver {
                NotificationCenter.default.removeObserver(
                    widgetDeepLinkObserver
                )
            }
        }

        func attachWebView(_ webView: WKWebView) {
            self.webView = webView
            waiverReminderBridge.webView = webView
        }

        private func notifyWebAppDidResume() {
            guard webView != nil else {
                return
            }

            webView?.evaluateJavaScript(
                """
                window.dispatchEvent(
                    new Event("gridironGuideNativeResume")
                );
                """
            )
            openPendingWaiverNotification()
        }

        func userContentController(
            _ userContentController: WKUserContentController,
            didReceive message: WKScriptMessage
        ) {
            if message.name == "openProvider" {
                openProvider(message)
                return
            }

            if message.name == "requestLocation" {
                requestLocation()
                return
            }

            if message.name == "followGame" {
                handleFollowGame(message)
                return
            }

            if message.name == "syncWidgetData" {
                handleWidgetDataSync(message)
                return
            }

            if message.name == "widgetHelp" {
                presentWidgetHelp()
                return
            }

            if message.name == GridironWaiverReminderBridge.handlerName {
                waiverReminderBridge.userContentController(
                    userContentController,
                    didReceive: message
                )
                return
            }
        }

        // MARK: - Lock Screen Widget

        private func handleWidgetDataSync(
            _ message: WKScriptMessage
        ) {
            guard
                JSONSerialization.isValidJSONObject(message.body),
                let data = try? JSONSerialization.data(
                    withJSONObject: message.body
                ),
                let snapshot = try? JSONDecoder().decode(
                    GridironWidgetSnapshot.self,
                    from: data
                )
            else {
                return
            }

            GridironWidgetStore.save(snapshot)
        }

        private func openPendingWidgetGame() {
            guard
                let gameID = UserDefaults.standard.string(
                    forKey: WidgetDeepLinkRouter.pendingGameIDKey
                ),
                !gameID.isEmpty,
                let data = try? JSONEncoder().encode(gameID),
                let jsonGameID = String(
                    data: data,
                    encoding: .utf8
                )
            else {
                return
            }

            let script = """
            typeof window.gridironGuideOpenGame === "function"
                ? window.gridironGuideOpenGame(\(jsonGameID))
                : false;
            """

            webView?.evaluateJavaScript(script) { result, _ in
                guard (result as? Bool) == true else {
                    return
                }
                UserDefaults.standard.removeObject(
                    forKey: WidgetDeepLinkRouter.pendingGameIDKey
                )
            }
        }

        private func presentWidgetHelp() {
            let alert = UIAlertController(
                title: "Add the Next Game Widget",
                message: "Long-press your iPhone Lock Screen, tap Customize, choose Lock Screen, then tap the widget area below the clock and select Gridiron Guide. The widget prioritizes followed games and favorite teams.",
                preferredStyle: .alert
            )
            alert.addAction(
                UIAlertAction(title: "Done", style: .default)
            )

            guard
                let scene = UIApplication.shared.connectedScenes
                    .compactMap({ $0 as? UIWindowScene })
                    .first(where: { $0.activationState == .foregroundActive }),
                let rootViewController = scene.windows
                    .first(where: { $0.isKeyWindow })?
                    .rootViewController
            else {
                return
            }

            var presenter = rootViewController
            while let presented = presenter.presentedViewController {
                presenter = presented
            }
            presenter.present(alert, animated: true)
        }

        // MARK: - Followed Game Notifications

        private func handleFollowGame(_ message: WKScriptMessage) {
            guard
                let body = message.body as? [String: Any],
                let action = body["action"] as? String,
                let gameID = body["gameId"] as? String
            else {
                return
            }

            let center = UNUserNotificationCenter.current()
            let notificationID = "GridironGuide.follow.\(gameID)"

            if action == "unfollow" {
                center.removePendingNotificationRequests(
                    withIdentifiers: [notificationID]
                )
                center.removeDeliveredNotifications(
                    withIdentifiers: [notificationID]
                )
                return
            }

            guard action == "follow" || action == "sync" else {
                return
            }

            let kickoff: Date? = {
                if let milliseconds = body["kickoffEpochMs"] as? NSNumber,
                   milliseconds.doubleValue > 0 {
                    return Date(
                        timeIntervalSince1970: milliseconds.doubleValue / 1000
                    )
                }

                if let kickoffText = body["kickoff"] as? String {
                    return parseKickoff(kickoffText)
                }

                return nil
            }()

            guard let kickoff, kickoff > Date() else {
                center.removePendingNotificationRequests(
                    withIdentifiers: [notificationID]
                )
                if action == "follow" {
                    sendFollowResult(
                        gameID: gameID,
                        action: action,
                        scheduled: false,
                        reason: "invalidKickoff"
                    )
                }
                return
            }

            let awayTeam = body["awayTeam"] as? String ?? "Away Team"
            let homeTeam = body["homeTeam"] as? String ?? "Home Team"
            let network = body["network"] as? String ?? ""

            center.getNotificationSettings { [weak self] settings in
                guard let self else { return }

                switch settings.authorizationStatus {
                case .authorized, .provisional, .ephemeral:
                    self.scheduleKickoffNotification(
                        center: center,
                        notificationID: notificationID,
                        gameID: gameID,
                        action: action,
                        kickoff: kickoff,
                        awayTeam: awayTeam,
                        homeTeam: homeTeam,
                        alertTitle: body["alertTitle"] as? String,
                        network: network
                    )

                case .notDetermined where action == "follow":
                    center.requestAuthorization(
                        options: [.alert, .sound]
                    ) { granted, _ in
                        if granted {
                            self.scheduleKickoffNotification(
                                center: center,
                                notificationID: notificationID,
                                gameID: gameID,
                                action: action,
                                kickoff: kickoff,
                                awayTeam: awayTeam,
                                homeTeam: homeTeam,
                                alertTitle: body["alertTitle"] as? String,
                                network: network
                            )
                        } else {
                            self.sendFollowResult(
                                gameID: gameID,
                                action: action,
                                scheduled: false,
                                reason: "permissionDenied"
                            )
                        }
                    }

                case .denied:
                    if action == "follow" {
                        self.sendFollowResult(
                            gameID: gameID,
                            action: action,
                            scheduled: false,
                            reason: "permissionDenied"
                        )
                    }

                default:
                    break
                }
            }
        }

        private func parseKickoff(_ value: String) -> Date? {
            let formatter = ISO8601DateFormatter()
            formatter.formatOptions = [
                .withInternetDateTime,
                .withFractionalSeconds
            ]

            if let date = formatter.date(from: value) {
                return date
            }

            formatter.formatOptions = [.withInternetDateTime]
            return formatter.date(from: value)
        }

        private func scheduleKickoffNotification(
            center: UNUserNotificationCenter,
            notificationID: String,
            gameID: String,
            action: String,
            kickoff: Date,
            awayTeam: String,
            homeTeam: String,
            alertTitle: String?,
            network: String
        ) {
            let interval = kickoff.timeIntervalSinceNow
            guard interval > 0 else {
                center.removePendingNotificationRequests(
                    withIdentifiers: [notificationID]
                )
                return
            }

            let content = UNMutableNotificationContent()
            content.title = alertTitle ?? "Kickoff: \(awayTeam) at \(homeTeam)"
            content.body = network.isEmpty
                ? "The game is starting now."
                : "Starting now on \(network)."
            content.sound = .default
            content.userInfo = ["gameId": gameID]

            let trigger = UNTimeIntervalNotificationTrigger(
                timeInterval: max(1, interval),
                repeats: false
            )
            let request = UNNotificationRequest(
                identifier: notificationID,
                content: content,
                trigger: trigger
            )

            // Adding a request with the same identifier replaces the previous
            // kickoff alert, so schedule changes cannot leave a stale notification.
            center.add(request) { [weak self] error in
                guard action == "follow" else { return }
                self?.sendFollowResult(
                    gameID: gameID,
                    action: action,
                    scheduled: error == nil,
                    reason: error == nil ? "scheduled" : "scheduleFailed"
                )
            }
        }

        private func sendFollowResult(
            gameID: String,
            action: String,
            scheduled: Bool,
            reason: String
        ) {
            let result: [String: Any] = [
                "gameId": gameID,
                "action": action,
                "scheduled": scheduled,
                "reason": reason
            ]

            guard
                let data = try? JSONSerialization.data(withJSONObject: result),
                let json = String(data: data, encoding: .utf8)
            else {
                return
            }

            DispatchQueue.main.async {
                self.webView?.evaluateJavaScript(
                    "window.gridironGuideNativeFollowResult?.(\(json));"
                )
            }
        }

        func userNotificationCenter(
            _ center: UNUserNotificationCenter,
            willPresent notification: UNNotification,
            withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
        ) {
            completionHandler([.banner, .list, .sound])
        }

        // MARK: - Weekly Waiver Notification Tap (v1.0.5)

        func userNotificationCenter(
            _ center: UNUserNotificationCenter,
            didReceive response: UNNotificationResponse,
            withCompletionHandler completionHandler: @escaping () -> Void
        ) {
            // Preserve the Follow Game notification handling and native delegate.
            if response.notification.request.identifier == GridironWaiverReminderBridge.identifier {
                // Persist the route until the bundled HTML has loaded on cold start.
                UserDefaults.standard.set(true, forKey: pendingWaiverRouteKey)
                DispatchQueue.main.async { [weak self] in
                    self?.openPendingWaiverNotification()
                }
            }
            completionHandler()
        }

        private func openPendingWaiverNotification() {
            guard UserDefaults.standard.bool(forKey: pendingWaiverRouteKey),
                  !waiverRouteInFlight,
                  let webView,
                  !webView.isLoading else { return }

            waiverRouteInFlight = true
            // Return false if the page's router is not installed yet so that
            // didFinish can retry without losing the notification tap.
            let script = """
            typeof window.gridironGuideOpenWaiversFromNotification === "function"
              ? (window.gridironGuideOpenWaiversFromNotification(), true)
              : false;
            """
            webView.evaluateJavaScript(script) { [weak self] result, error in
                guard let self else { return }
                self.waiverRouteInFlight = false
                if error == nil, (result as? Bool) == true {
                    UserDefaults.standard.removeObject(forKey: self.pendingWaiverRouteKey)
                }
            }
        }

        // MARK: - Provider Launching

        private func openProvider(_ message: WKScriptMessage) {
            guard
                let body = message.body as? [String: Any],
                let providerKey = body["providerKey"] as? String,
                let urlString = body["url"] as? String,
                let webURL = URL(string: urlString)
            else {
                return
            }

            DispatchQueue.main.async {
                self.launchProvider(
                    providerKey: providerKey,
                    webURL: webURL
                )
            }
        }

        private func launchProvider(
            providerKey: String,
            webURL: URL
        ) {
            UIApplication.shared.open(
                webURL,
                options: [.universalLinksOnly: true]
            ) { universalLinkOpened in

                if universalLinkOpened {
                    return
                }

                self.tryProviderApp(
                    providerKey: providerKey,
                    webURL: webURL
                )
            }
        }

        private func tryProviderApp(
            providerKey: String,
            webURL: URL
        ) {
            guard
                let appURLString = providerAppURLs[providerKey],
                let appURL = URL(string: appURLString)
            else {
                openProviderWebsite(webURL)
                return
            }

            UIApplication.shared.open(
                appURL,
                options: [:]
            ) { appOpened in

                if appOpened {
                    return
                }

                self.openProviderWebsite(webURL)
            }
        }

        private func openProviderWebsite(_ webURL: URL) {
            UIApplication.shared.open(
                webURL,
                options: [:],
                completionHandler: nil
            )
        }

        // MARK: - Location

        private func requestLocation() {
            DispatchQueue.main.async {
                // Reuse a recent market-level location rather than waking GPS on
                // repeated app launches or quick provider round-trips.
                if let cached = self.readCachedLocation() {
                    self.sendLocation(cached)
                    return
                }

                guard !self.locationRequestInFlight else {
                    return
                }
                self.locationRequestInFlight = true

                switch self.locationManager.authorizationStatus {

                case .notDetermined:
                    self.locationManager.requestWhenInUseAuthorization()

                case .authorizedWhenInUse, .authorizedAlways:
                    self.locationManager.requestLocation()

                case .denied, .restricted:
                    self.locationRequestInFlight = false
                    self.sendLocationError()

                @unknown default:
                    self.locationRequestInFlight = false
                    self.sendLocationError()
                }
            }
        }

        func locationManagerDidChangeAuthorization(
            _ manager: CLLocationManager
        ) {
            guard locationRequestInFlight else {
                return
            }

            if manager.authorizationStatus == .authorizedWhenInUse ||
               manager.authorizationStatus == .authorizedAlways {
                manager.requestLocation()
            } else if manager.authorizationStatus == .denied ||
                      manager.authorizationStatus == .restricted {
                locationRequestInFlight = false
                sendLocationError()
            }
        }

        func locationManager(
            _ manager: CLLocationManager,
            didUpdateLocations locations: [CLLocation]
        ) {
            guard let location = locations.last else {
                locationRequestInFlight = false
                sendLocationError()
                return
            }

            locationRequestInFlight = false
            manager.stopUpdatingLocation()
            cacheLocation(location)
            sendLocation(location)
        }

        func locationManager(
            _ manager: CLLocationManager,
            didFailWithError error: Error
        ) {
            if let clError = error as? CLError,
               clError.code == .locationUnknown {
                // Core Location may transiently report locationUnknown. Treat it
                // as retryable and do not surface it as an app-level error.
                locationRequestInFlight = false
                return
            }

            locationRequestInFlight = false
            if let cached = readCachedLocation() {
                sendLocation(cached)
            } else {
                sendLocationError()
            }
        }

        private func sendLocation(_ location: CLLocation) {
            let latitude = location.coordinate.latitude
            let longitude = location.coordinate.longitude

            let javascript =
                "window.gridironGuideNativeLocation(\(latitude), \(longitude));"

            DispatchQueue.main.async {
                self.webView?.evaluateJavaScript(javascript)
            }
        }

        private func cacheLocation(_ location: CLLocation) {
            let defaults = UserDefaults.standard
            defaults.set(location.coordinate.latitude, forKey: cachedLatitudeKey)
            defaults.set(location.coordinate.longitude, forKey: cachedLongitudeKey)
            defaults.set(Date().timeIntervalSince1970, forKey: cachedLocationDateKey)
        }

        private func readCachedLocation() -> CLLocation? {
            let defaults = UserDefaults.standard
            let savedAt = defaults.double(forKey: cachedLocationDateKey)
            guard savedAt > 0,
                  Date().timeIntervalSince1970 - savedAt <= cachedLocationMaxAge else {
                return nil
            }

            let latitude = defaults.double(forKey: cachedLatitudeKey)
            let longitude = defaults.double(forKey: cachedLongitudeKey)
            guard CLLocationCoordinate2DIsValid(
                CLLocationCoordinate2D(latitude: latitude, longitude: longitude)
            ) else {
                return nil
            }

            return CLLocation(latitude: latitude, longitude: longitude)
        }

        private func sendLocationError() {
            DispatchQueue.main.async {
                self.webView?.evaluateJavaScript(
                    "window.gridironGuideNativeLocationError();"
                )
            }
        }

        // MARK: - Web Navigation

        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            guard let url = navigationAction.request.url else {
                decisionHandler(.allow)
                return
            }

            let scheme = url.scheme?.lowercased() ?? ""

            if scheme == "http" || scheme == "https" {
                UIApplication.shared.open(url)
                decisionHandler(.cancel)
                return
            }

            decisionHandler(.allow)
        }

        func webView(
            _ webView: WKWebView,
            didFinish navigation: WKNavigation!
        ) {
            openPendingWidgetGame()
            openPendingWaiverNotification()

            // Keep the native dark background visible until the bundled HTML has
            // completed its first navigation, then reveal the WebView smoothly.
            guard webView.alpha < 1.0 else {
                return
            }

            UIView.animate(
                withDuration: 0.16,
                delay: 0,
                options: [.curveEaseOut, .beginFromCurrentState]
            ) {
                webView.alpha = 1.0
            }
        }

        func makeWebViewConfiguration() -> WKWebViewConfiguration {
            let configuration = WKWebViewConfiguration()

            if let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String,
               let data = try? JSONEncoder().encode(version),
               let literal = String(data: data, encoding: .utf8) {
                configuration.userContentController.addUserScript(WKUserScript(
                    source: "window.ggAppVersion = "+literal+";",
                    injectionTime: .atDocumentStart,
                    forMainFrameOnly: true
                ))
            }

            configuration.userContentController.add(
                self,
                name: "openProvider"
            )

            configuration.userContentController.add(
                self,
                name: "requestLocation"
            )

            configuration.userContentController.add(
                self,
                name: "followGame"
            )

            configuration.userContentController.add(
                self,
                name: "syncWidgetData"
            )

            configuration.userContentController.add(
                self,
                name: "widgetHelp"
            )

            // A second message-handler name, not a replacement for followGame.
            configuration.userContentController.add(
                self,
                name: GridironWaiverReminderBridge.handlerName
            )

            return configuration
        }
    }

    func makeUIView(context: Context) -> WKWebView {

        let configuration =
            context.coordinator.makeWebViewConfiguration()

        let webView = WKWebView(
            frame: .zero,
            configuration: configuration
        )

        context.coordinator.attachWebView(webView)
        webView.navigationDelegate = context.coordinator

        // Match the bundled web app background during WKWebView startup so there
        // is no white frame between the native launch screen and first HTML paint.
        let appBackground = UIColor(
            red: 7.0 / 255.0,
            green: 10.0 / 255.0,
            blue: 18.0 / 255.0,
            alpha: 1.0
        )
        webView.isOpaque = true
        webView.backgroundColor = appBackground
        webView.scrollView.backgroundColor = appBackground

        // Prevent WKWebView's unpainted/default frame from ever being visible.
        // The SwiftUI root beneath it is already the exact same dark color.
        webView.alpha = 0.0

        webView.scrollView.bounces = false
        webView.scrollView.alwaysBounceVertical = false
        webView.scrollView.alwaysBounceHorizontal = false

        if let url = Bundle.main.url(
            forResource: "index",
            withExtension: "html"
        ) {
            webView.loadFileURL(
                url,
                allowingReadAccessTo: url.deletingLastPathComponent()
            )
        }

        return webView
    }

    func updateUIView(
        _ webView: WKWebView,
        context: Context
    ) {
    }
}

struct ContentView: View {
    var body: some View {
        ZStack {
            Color(red: 7.0 / 255.0, green: 10.0 / 255.0, blue: 18.0 / 255.0)
                .ignoresSafeArea()

            WebView()
                .ignoresSafeArea()
        }
    }
}

#Preview {
    ContentView()
        .preferredColorScheme(.dark)
}

// v1.0.5: Dedicated weekly alert scheduler; included in ContentView.swift
// so this update requires no additional Swift source file in the project.
final class GridironWaiverReminderBridge: NSObject, WKScriptMessageHandler {
    static let identifier = "gridironGuide.weeklyWaivers.tuesday6pm.v1"
    static let handlerName = "waiverReminder"

    weak var webView: WKWebView?
    private let notifications = UNUserNotificationCenter.current()
    private let pacificTimeZone = TimeZone(identifier: "America/Los_Angeles")!

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard message.name == Self.handlerName,
              let payload = message.body as? [String: Any],
              let action = payload["action"] as? String else { return }

        switch action {
        case "status": reportStatus()
        case "enable": enable()
        case "disable": disable()
        default: break
        }
    }

    private func enable() {
        notifications.getNotificationSettings { [weak self] settings in
            guard let self = self else { return }
            switch settings.authorizationStatus {
            case .authorized, .provisional, .ephemeral:
                self.scheduleWeeklyReminder()
            case .notDetermined:
                self.notifications.requestAuthorization(options: [.alert, .sound]) { granted, error in
                    if granted && error == nil {
                        self.scheduleWeeklyReminder()
                    } else {
                        self.reportResult(enabled: false,
                                          reason: "permissionDenied")
                    }
                }
            default:
                self.reportResult(enabled: false, reason: "permissionDenied")
            }
        }
    }

    private func scheduleWeeklyReminder() {
        // Calendar weekday 3 is Tuesday (Sunday = 1). Time zone is explicitly
        // America/Los_Angeles, so the intended wall clock time remains 6 PM
        // Pacific through daylight-saving transitions.
        var components = DateComponents()
        components.calendar = Calendar(identifier: .gregorian)
        components.timeZone = pacificTimeZone
        components.weekday = 3
        components.hour = 18
        components.minute = 0

        let content = UNMutableNotificationContent()
        content.title = "Gridiron Guide · Waiver Wire"
        content.body = "It's Tuesday — check this week's fantasy waiver picks."
        content.sound = .default
        content.userInfo = ["gridironDestination": "waivers"]

        let trigger = UNCalendarNotificationTrigger(dateMatching: components,
                                                    repeats: true)
        let request = UNNotificationRequest(identifier: Self.identifier,
                                            content: content,
                                            trigger: trigger)

        // A stable identifier keeps this one weekly request rather than
        // accumulating duplicate notifications if the toggle is used repeatedly.
        notifications.add(request) { [weak self] error in
            guard let self = self else { return }
            if error != nil {
                self.reportResult(enabled: false, reason: "schedulingFailed")
            } else {
                self.reportStatus()
            }
        }
    }

    private func disable() {
        // Remove only the waiver request; leave Follow Game notifications alone.
        notifications.removePendingNotificationRequests(withIdentifiers: [Self.identifier])
        notifications.removeDeliveredNotifications(withIdentifiers: [Self.identifier])
        reportResult(enabled: false)
    }

    private func reportStatus() {
        notifications.getNotificationSettings { [weak self] settings in
            guard let self = self else { return }
            self.notifications.getPendingNotificationRequests { requests in
                let scheduled = requests.contains { $0.identifier == Self.identifier }
                let allowed: Bool
                switch settings.authorizationStatus {
                case .authorized, .provisional, .ephemeral: allowed = true
                default: allowed = false
                }
                self.reportResult(enabled: scheduled && allowed,
                                  reason: (scheduled && !allowed) ? "permissionDenied" : nil)
            }
        }
    }

    private func reportResult(enabled: Bool, reason: String? = nil) {
        var payload: [String: Any] = ["enabled": enabled]
        if let reason = reason { payload["reason"] = reason }
        guard let data = try? JSONSerialization.data(withJSONObject: payload),
              let json = String(data: data, encoding: .utf8) else { return }
        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript(
                "window.gridironGuideWaiverReminderResult?.(\(json));",
                completionHandler: nil
            )
        }
    }
}

