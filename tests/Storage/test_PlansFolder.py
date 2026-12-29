import os
import re
from pathlib import Path

import app.Storage.PlansFolder
from app.Storage.PlansFolder import PlansFolder


def folder_at(directory) -> PlansFolder:
    return PlansFolder(str(directory), None)


def test_findProblem_writable_isNoneAndLeavesNothing(tmp_path):
    assert folder_at(tmp_path).find_problem() is None
    assert list(tmp_path.iterdir()) == []


def test_findProblem_notMounted_saysSo(tmp_path):
    assert folder_at(tmp_path / 'gone').find_problem() == f"{tmp_path / 'gone'} is not mounted"


def test_findProblem_cannotWrite_saysWhy(tmp_path, monkeypatch):
    def refuse(*arguments, **keywords):
        raise PermissionError(13, 'Permission denied')

    monkeypatch.setattr(app.Storage.PlansFolder, 'open', refuse, raising=False)

    assert folder_at(tmp_path).find_problem() == f"{tmp_path} cannot be written: Permission denied"


def test_findProblem_readsBackOtherwise_saysSoAndLeavesNothing(tmp_path, monkeypatch):
    written: list[str] = []

    class File:
        def __init__(self, path, mode, encoding):
            self.path = path

        def __enter__(self):
            return self

        def __exit__(self, *details):
            return False

        def write(self, value):
            written.append(self.path)
            Path(self.path).write_text(value, encoding='utf-8')

        def read(self):
            return 'something else'

    monkeypatch.setattr(app.Storage.PlansFolder, 'open', File, raising=False)

    assert folder_at(tmp_path).find_problem() == f"A file written into {tmp_path} read back differently"
    [probe_file] = written
    assert re.fullmatch(r'\.health-[0-9a-f]{8}\.tmp', os.path.basename(probe_file))
    assert list(tmp_path.iterdir()) == []
