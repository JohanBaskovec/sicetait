// Identité locale du joueur (pas de compte) : un identifiant et un prénom mémorisés.
const PID_KEY = "sicetait.pid";
const NAME_KEY = "sicetait.name";

function randomId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

let memoryPid: string | null = null;

export function getPlayerId(): string {
  const s = storage();
  let pid = s?.getItem(PID_KEY) ?? memoryPid;
  if (!pid) {
    pid = randomId();
    s?.setItem(PID_KEY, pid);
    memoryPid = pid;
  }
  return pid;
}

export function getName(): string {
  return storage()?.getItem(NAME_KEY) ?? "";
}

export function setName(name: string) {
  storage()?.setItem(NAME_KEY, name.trim());
}
