"""Runs the bot on your server. Use these on your PC, from the bot's folder.

  py server.py setup     first time: asks for the server's IP and key, copies the bot over and starts it
  py server.py send      sends new code or settings, and restarts the bot
  py server.py status    is it running, how much memory is free, and its latest messages
  py server.py stop      stops it (send starts it again)

Don't run "node bot.js" on your PC while the server runs it, or two copies will answer.
"""
import io
import os
import re
import subprocess
import sys
import tarfile

FOLDER = os.path.dirname(os.path.abspath(__file__))
SERVER_SETTINGS = os.path.join(FOLDER, "server.env")     # The IP and where the key is. Git ignores it
BOT_SETTINGS = os.path.join(FOLDER, ".env")
SERVER_USER = os.environ.get("SERVER_USER", "ubuntu")
SERVER_PORT = os.environ.get("SERVER_PORT", "22")
SERVER_FOLDER = "tournamentbot"
SERVICE = "tournamentbot.service"

STATUS_COMMAND = f"""
echo "Bot: $(systemctl is-active {SERVICE})"
free -m | awk '/Mem:/ {{print "Memory: " $3 " MB used of " $2}} /Swap:/ {{print "Spare memory: " $3 " MB used of " $2}}'
echo "The bot itself: $(( $(systemctl show {SERVICE} -p MemoryCurrent --value | grep -E '^[0-9]+$' || echo 0) / 1048576 )) MB"
echo "Running since: $(systemctl show {SERVICE} -p ActiveEnterTimestamp --value)"
echo "Restarted after a crash: $(systemctl show {SERVICE} -p NRestarts --value) times"
echo; echo "Latest messages:"
journalctl -u {SERVICE} -n 15 --no-pager -o cat
"""


# ---------------------------------------------------------------- Server settings

def read_settings(path):
    with open(path, encoding="utf-8-sig") as file:
        lines = [line.strip() for line in file if "=" in line and not line.lstrip().startswith("#")]
    return {name.strip(): value.strip() for name, value in (line.split("=", 1) for line in lines)}


def ask_for_server():
    ip = input("Server's public IP address: ").strip()
    if not re.fullmatch(r"\d{1,3}(\.\d{1,3}){3}", ip):
        sys.exit("That isn't an IP address. It looks like 123.45.67.89 and is on the server's page in Oracle.")

    key = os.path.abspath(os.path.expanduser(input("Path of the private key file: ").strip().strip("\"'& ")))
    if not os.path.isfile(key):
        sys.exit(f"There is no file at {key}")
    with open(key, "rb") as file:
        if b"PRIVATE KEY" not in file.read(200):
            sys.exit("That isn't a private key. Pick the file ending in .key, not .key.pub")
    if os.path.dirname(key) == FOLDER:
        sys.exit("Move the key out of the bot's folder first, so it can never end up on GitHub.")

    lock_key(key)
    with open(SERVER_SETTINGS, "w", encoding="utf-8") as file:
        file.write(f"IP={ip}\nKEY={key}\n")


# Make the key readable only by you, because ssh refuses it otherwise
def lock_key(key):
    if os.name != "nt":
        os.chmod(key, 0o600)
        return
    for change in (["/inheritance:r"], ["/grant:r", f"{os.environ['USERNAME']}:R"]):
        subprocess.run(["icacls", key, *change], stdout=subprocess.DEVNULL, check=False)


def run_on_server(command, data=None):
    if not os.path.exists(SERVER_SETTINGS):
        sys.exit("Run this first: py server.py setup")
    server = read_settings(SERVER_SETTINGS)
    ssh = ["ssh", "-i", server["KEY"], "-p", SERVER_PORT, "-o", "ConnectTimeout=20",
           "-o", "StrictHostKeyChecking=accept-new", f"{SERVER_USER}@{server['IP']}", command]
    try:
        result = subprocess.run(ssh, input=data, check=False)
    except FileNotFoundError:
        sys.exit("Windows can't find ssh. Turn on OpenSSH Client in Settings > System > Optional features.")
    if result.returncode == 255:
        sys.exit("Couldn't connect to the server. Check that it's running and that the IP address is right.")
    return result.returncode


# ---------------------------------------------------------------- Sending the bot

# The real bot needs its own settings, so catch mistakes before they reach the server
def check_bot_settings():
    if not os.path.exists(BOT_SETTINGS):
        sys.exit("There is no .env file yet. Copy example.env to .env and fill it in with your public server's IDs.")
    settings = read_settings(BOT_SETTINGS)
    needed = ["DISCORD_TOKEN", "OSU_CLIENT_ID", "OSU_CLIENT_SECRET", "DRAFT_CHANNEL_ID", "ANNOUNCEMENT_CHANNEL_ID", "USER_ID"]
    missing = [name for name in needed if not settings.get(name)]
    if missing:
        sys.exit(f"These are missing from .env: {', '.join(missing)}")
    if '"' in settings.get("REGIONS", ""):
        sys.exit("Take the quotes out of REGIONS in .env, or the bot only reads the first region.")
    print(f"Drafts go to channel {settings['DRAFT_CHANNEL_ID']}, "
          f"and announcements to {settings['ANNOUNCEMENT_CHANNEL_ID']}.")


def files_to_send():
    names = [name for name in os.listdir(FOLDER) if name.endswith(".js")]
    names += ["package.json", "package-lock.json", "setup_server.sh", ".env"]
    names += [f"readers/{name}" for name in os.listdir(os.path.join(FOLDER, "readers"))]
    return sorted(names)


# Pack the files in memory. state.json isn't included, so the server keeps its own.
def pack_files():
    packed = io.BytesIO()
    with tarfile.open(fileobj=packed, mode="w:gz") as archive:
        for name in files_to_send():
            with open(os.path.join(FOLDER, name), "rb") as file:
                content = file.read().replace(b"\r\n", b"\n")
            entry = tarfile.TarInfo(name)
            entry.size = len(content)
            entry.mode = 0o600 if name == ".env" else 0o644
            archive.addfile(entry, io.BytesIO(content))
    return packed.getvalue()


def send():
    check_bot_settings()
    print("Sending the bot")
    if run_on_server(f"mkdir -p {SERVER_FOLDER} && tar xzf - -C {SERVER_FOLDER}", pack_files()):
        sys.exit("The files didn't arrive. Nothing was restarted.")
    if run_on_server(f"bash {SERVER_FOLDER}/setup_server.sh"):
        sys.exit("The setup stopped before it finished. The lines above say why. You can run it again safely.")
    print("Done. Wait a minute, then run: py server.py status")


def setup():
    ask_for_server()
    send()


def status():
    run_on_server(STATUS_COMMAND)


def stop():
    if run_on_server(f"sudo systemctl stop {SERVICE}") == 0:
        print("Stopped. Start it again with: py server.py send")


COMMANDS = {"setup": setup, "send": send, "status": status, "stop": stop}

if __name__ == "__main__":
    command = COMMANDS.get(sys.argv[1]) if len(sys.argv) == 2 else None
    if not command:
        sys.exit(__doc__)
    command()
