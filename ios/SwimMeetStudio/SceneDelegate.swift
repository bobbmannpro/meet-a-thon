// One window with the swimmeet.studio page. Meet files opened from the Files app,
// Mail, AirDrop or the Share sheet arrive here and go to the page.
import UIKit

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var page: WebViewController?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession,
               options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        let page = WebViewController()
        self.page = page
        let window = UIWindow(windowScene: windowScene)
        window.rootViewController = page
        window.makeKeyAndVisible()
        self.window = window
        // Cold start: the app was opened by tapping a meet file.
        let urls = connectionOptions.urlContexts.map { $0.url }
        if !urls.isEmpty { page.receive(urls, how: "start") }
    }

    // The app was already open (or in the background) and a meet file was opened with it.
    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        let urls = URLContexts.map { $0.url }
        if !urls.isEmpty { page?.receive(urls, how: "open") }
    }

}
