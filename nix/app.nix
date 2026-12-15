# X-Tasks as X-App's Nix lib builds it; the flake and shell.nix both read it.
{
  name = "x-tasks";
  display_name = "X-Tasks";
  env_prefix = "X_TASKS";
  src = ../.;
  description = "A todo manager whose devices sync through your own server";
  module_description = "a web app for tasks that its devices sync with";
  desktop_comment = "Todo manager";
  desktop_categories = [ "Office" "ProjectManagement" ];
  port = 3918;
  # The daemon's libp2p sync port, TCP and UDP, which the module's syncPort defaults to and openFirewall opens.
  sync_port = 23928;
  database_file = "tasks.db";
  sync_example = "https://tasks.example.org/api/";
  link_scheme = "x-tasks";
  # The daemon shows notifications with notify-send and opens a clicked task with xdg-open.
  desktop_path = pkgs: [ pkgs.libnotify pkgs.xdg-utils ];
  # The server kept its data in /var/lib/x-tasks-server before it ran on X-App, so it stays there.
  state_name = "x-tasks-server";
}
