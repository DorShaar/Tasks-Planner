import os
import secrets

PROBE_FILE_RANDOM_BYTES = 4
PROBE_VALUE_RANDOM_BYTES = 8


class PlansFolder:
    """The folder every plan lives under: where the container sees it, and the host folder mounted there."""

    def __init__(self, directory: str, host_folder: str | None):
        self.directory = directory
        # It is None when whoever started the container did not name it.
        self.host_folder = host_folder

    def find_problem(self) -> str | None:
        """Answers why a plan cannot be kept in the folder, or None when a file written into it reads back the same."""

        if not os.path.isdir(self.directory):
            return f"{self.directory} is not mounted"
        probe_file = os.path.join(self.directory, f".health-{secrets.token_hex(PROBE_FILE_RANDOM_BYTES)}.tmp")
        try:
            return self._write_and_read_back(probe_file)
        except OSError as error:
            return f"{self.directory} cannot be written: {error.strerror or error}"
        finally:
            _remove_if_there(probe_file)

    def _write_and_read_back(self, probe_file: str) -> str | None:
        value = secrets.token_hex(PROBE_VALUE_RANDOM_BYTES)
        with open(probe_file, 'w', encoding='utf-8') as file:
            file.write(value)
        with open(probe_file, 'r', encoding='utf-8') as file:
            is_the_same = file.read() == value
        return None if is_the_same else f"A file written into {self.directory} read back differently"


def _remove_if_there(path: str) -> None:
    try:
        os.remove(path)
    except OSError:
        pass
