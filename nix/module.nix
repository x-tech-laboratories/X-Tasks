# The X-Tasks server's options under their older names, services.x-tasks-server, which now set X-App's services.x-tasks.
{ lib, ... }:

let
  renamed = from: to: lib.mkRenamedOptionModule [ "services" "x-tasks-server" from ] [ "services" "x-tasks" to ];
in
{
  imports = [
    (renamed "enable" "enable")
    (renamed "package" "package")
    (renamed "host" "host")
    (renamed "port" "port")
    (renamed "syncAddress" "syncAddress")
    (renamed "openFirewall" "openFirewall")
    (renamed "passwordHashFile" "adminsFile")
  ];
}
