{
  description = "X-Tasks — a todo manager whose devices sync through your own server";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
    x-app.url = "github:x-tech-laboratories/X-App";
    x-webview = {
      url = "github:x-tech-laboratories/X-WebView";
      inputs.nixpkgs.follows = "nixpkgs";
      inputs.flake-utils.follows = "flake-utils";
    };
  };

  outputs = { self, nixpkgs, flake-utils, x-app, x-webview }:
    let
      app = import ./app.nix;
    in
    flake-utils.lib.eachSystem [ "x86_64-linux" "aarch64-linux" ] (system:
      let
        pkgs = import nixpkgs { inherit system; };
        desktop = x-app.lib.desktop_package pkgs app;
      in
      {
        packages.default = x-app.lib.package pkgs app;
        packages.desktop = desktop;

        # The desktop app run on the system WebKit by X-WebView, for Linux phones such as the PinePhone that Chromium cannot draw on.
        packages.webview = x-webview.lib.${system}.wrap_app {
          name = "x-tasks";
          app = "${desktop}/lib/x-tasks-desktop";
          share = desktop;
          environment.X_TASKS_LAUNCHER = "x-tasks";
          path = [ pkgs.libnotify pkgs.xdg-utils ];
        };

        devShells.default = x-app.lib.shell pkgs app;
        devShells.android = x-app.lib.android_shell nixpkgs system;
        # The Android shell plus an emulator: `x-tasks-emulator` starts it, `x-tasks-emulator-install` builds and runs the app on it.
        devShells.android-emulator = x-app.lib.android_emulator_shell nixpkgs system app;
      }
    ) // {
      # X-App's services.x-tasks, with the older services.x-tasks-server names still taken.
      nixosModules.default = {
        imports = [ (x-app.lib.module self app) ./module.nix ];
      };
    };
}
