import json
import os
import re
import secrets
from pathlib import Path

from app.Plans.Errors import NotFound, PlannerError

MAX_FOLDER_NAME_LENGTH = 100
TEMPORARY_NAME_RANDOM_BYTES = 4
JSON_INDENT = 2

_WINDOWS_FORBIDDEN_CHARACTERS = re.compile(r'[<>:"/\\|?*\x00-\x1f\x7f]')
_WINDOWS_RESERVED_NAMES = re.compile(r'^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$', re.IGNORECASE)


class Workspace:
    """Every plan lives under this host folder. A path the page sends is relative to it and never leaves it."""

    def __init__(self, root: str):
        self.root = Path(root)

    def resolve(self, relative: str) -> Path:
        path = self.root
        for name in _folder_names(relative or ''):
            path = path / check_folder_name(name)

        if not path.resolve().is_relative_to(self.root.resolve()):
            raise PlannerError("That folder is outside the plans folder")
        return path

    def resolve_existing(self, relative: str) -> Path:
        path = self.resolve(relative)
        if not path.is_dir():
            raise NotFound(f"There is no folder '{relative}' in the plans folder")
        return path

    def relative(self, path: Path) -> str:
        if path == self.root:
            return ''
        return path.relative_to(self.root).as_posix()

    def own_file(self, name: str) -> Path:
        """Answers the path of a file of the service's own at the root, such as the templates."""

        return self.root / name


def check_folder_name(name: str) -> str:
    if name.strip() == '':
        raise PlannerError("A folder needs a name")
    if name.startswith('.'):
        raise PlannerError(f"A folder's name cannot start with a dot: '{name}'")
    if _WINDOWS_FORBIDDEN_CHARACTERS.search(name):
        raise PlannerError(f"A folder's name cannot hold any of < > : \" / \\ | ? *: '{name}'")
    if name != name.rstrip(' .'):
        raise PlannerError(f"A folder's name cannot end with a space or a dot: '{name}'")
    if _WINDOWS_RESERVED_NAMES.match(name):
        raise PlannerError(f"Windows keeps '{name}' for itself")
    if len(name) > MAX_FOLDER_NAME_LENGTH:
        raise PlannerError(f"A folder's name is at most {MAX_FOLDER_NAME_LENGTH} characters")
    return name


def read_json(path: Path) -> dict:
    with open(path, 'r', encoding='utf-8') as file:
        data = json.load(file)
    if not isinstance(data, dict):
        raise ValueError(f"{path.name} is not a JSON object")
    return data


def write_json(path: Path, data: dict) -> None:
    """
    Writes a temporary file beside the path and renames it over it, so a crash leaves the old file or the new one.
    The temporary file's name starts with a dot, so nothing lists it.
    """

    temporary = path.with_name(f".{path.name}.{secrets.token_hex(TEMPORARY_NAME_RANDOM_BYTES)}.tmp")
    try:
        with open(temporary, 'w', encoding='utf-8') as file:
            json.dump(data, file, ensure_ascii=False, indent=JSON_INDENT)
            file.write('\n')
            file.flush()
            os.fsync(file.fileno())
        os.replace(temporary, path)
    except BaseException:
        temporary.unlink(missing_ok=True)
        raise


def _folder_names(relative: str) -> list[str]:
    return [name for name in relative.strip().strip('/').split('/') if name != '']
