import pytest

from app.Plans.Errors import NotFound, PlannerError
from app.Storage.DirectoryBrowser import DirectoryBrowser
from app.Storage.Workspace import write_json
from tests.conftest import listed, new_plan


class TestPickingAFolder:
    def test_browse_plansFolder_listsItsVisibleFolders(self, workspace):
        (workspace.root / 'car').mkdir()
        (workspace.root / 'Home').mkdir()
        (workspace.root / '.templates').mkdir()
        (workspace.root / 'notes.txt').write_text('not a folder')

        listing = DirectoryBrowser(workspace).browse('').to_json()

        assert listing["path"] == '' and listing["parent"] is None
        assert [folder["name"] for folder in listing["directories"]] == ['car', 'Home']
        assert listing["canHoldPlan"] is False

    def test_browse_folderInside_saysItsParentAndPlans(self, workspace, service):
        new_plan(service, folder='home/car')

        listing = DirectoryBrowser(workspace).browse('home').to_json()

        assert listing["parent"] == '' and listing["name"] == 'home'
        assert listing["directories"] == [{"name": "car", "path": "home/car", "hasPlan": True}]
        assert listing["canHoldPlan"] is False

    def test_make_newName_makesTheFolderTrimmed(self, workspace):
        made = DirectoryBrowser(workspace).make('', ' Trip to Rome ').to_json()

        assert made["path"] == 'Trip to Rome'
        assert (workspace.root / 'Trip to Rome').is_dir()
        assert made["canHoldPlan"] is True

    def test_make_folderAlreadyThere_isRefused(self, workspace):
        (workspace.root / 'car').mkdir()
        with pytest.raises(PlannerError, match='already there'):
            DirectoryBrowser(workspace).make('', 'car')

    @pytest.mark.parametrize('name', ['..', '.hidden', 'a/b', 'a\\b', 'what?', 'CON', 'nul.txt', 'ends.', 'ends .', ''])
    def test_make_nameWindowsOrTheServiceWouldNotTake_isRefused(self, workspace, name):
        with pytest.raises(PlannerError):
            DirectoryBrowser(workspace).make('', name)

    @pytest.mark.parametrize('path', ['../outside', 'car/../..', '.templates', '/etc'])
    def test_browse_pathOutsideThePlansFolder_isRefused(self, workspace, path):
        (workspace.root / 'car').mkdir()
        with pytest.raises((PlannerError, NotFound)):
            DirectoryBrowser(workspace).browse(path)

    def test_browse_folderNotThere_isNotFound(self, workspace):
        with pytest.raises(NotFound):
            DirectoryBrowser(workspace).browse('nowhere')


class TestPlanFiles:
    def test_writeJson_planWritten_leavesNothingBesideIt(self, workspace, service):
        new_plan(service)

        assert sorted(path.name for path in (workspace.root / 'car').iterdir()) == ['plan.json']

    def test_writeJson_writeFails_leavesTheOldFile(self, workspace):
        path = workspace.root / 'plan.json'
        write_json(path, {"a": 1})

        with pytest.raises(TypeError):
            write_json(path, {"a": object()})

        assert path.read_text(encoding='utf-8').strip() == '{\n  "a": 1\n}'
        assert [entry.name for entry in workspace.root.iterdir()] == ['plan.json']

    def test_list_planCannotBeRead_isListedWithWhy(self, workspace, service):
        new_plan(service)
        (workspace.root / 'broken').mkdir()
        (workspace.root / 'broken' / 'plan.json').write_text('{not json', encoding='utf-8')

        plans = listed(service)

        broken = next(plan for plan in plans if plan["directory"] == 'broken')
        assert broken["id"] is None and 'cannot be read' in broken["error"]

    def test_list_planOfALaterVersion_isNotRead(self, workspace, service):
        (workspace.root / 'future').mkdir()
        write_json(workspace.root / 'future' / 'plan.json', {"version": 99, "id": "plan_x", "name": "x", "tasks": []})

        assert 'newer than this service reads' in listed(service)[0]["error"]
