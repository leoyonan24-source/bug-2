"""Archive and graph integrity checks, independent of Scratch's JavaScript VM."""
from copy import deepcopy
import json
from pathlib import Path
import tempfile
import unittest
import xml.etree.ElementTree as ET
import zipfile

from ecosystem.validation import ValidationError, validate_archive, validate_project


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "bugs (1).sb3"


class ProjectTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from ecosystem.project import generate
        cls.directory = tempfile.TemporaryDirectory()
        cls.output = Path(cls.directory.name) / "ecosystem.sb3"
        cls.generated = generate(SOURCE, cls.output)
        with zipfile.ZipFile(cls.output) as archive:
            cls.project = json.loads(archive.read("project.json"))
            cls.assets = {name: archive.read(name) for name in archive.namelist()
                          if name != "project.json"}

    @classmethod
    def tearDownClass(cls):
        cls.directory.cleanup()

    def test_generated_archive_is_complete_and_keeps_source_art(self):
        report = validate_archive(self.output)
        self.assertGreater(report["blocks"], 0)
        self.assertGreater(report["procedures"], 0)
        self.assertIn("pen", report["extensions"])
        self.assertEqual(self.generated, self.project)
        # Normalized costumes have new pivots/viewports and therefore new hashes.
        # Their original SVG art must still appear intact inside those wrappers.
        packaged_elements = {ET.tostring(element) for name, data in self.assets.items()
                             if name.endswith(".svg")
                             for element in ET.fromstring(data).iter()}
        with zipfile.ZipFile(SOURCE) as original:
            source_project = json.loads(original.read("project.json"))
            for target in source_project["targets"]:
                if target["isStage"]:
                    continue
                for costume in target["costumes"]:
                    name = costume["md5ext"]
                    source_svg = ET.fromstring(original.read(name))
                    for element in source_svg:
                        self.assertIn(ET.tostring(element), packaged_elements, costume["name"])

    def test_dangling_block_reference_is_rejected(self):
        project = deepcopy(self.project)
        block = next(block for target in project["targets"] for block in target["blocks"].values()
                     if block["topLevel"])
        block["next"] = "a-block-that-does-not-exist"
        with self.assertRaisesRegex(ValidationError, "unknown block reference"):
            validate_project(project, self.assets)

    def test_corrupt_asset_is_rejected(self):
        assets = dict(self.assets)
        costume = self.project["targets"][0]["costumes"][0]
        assets[costume["md5ext"]] += b"corrupt"
        with self.assertRaisesRegex(ValidationError, "asset hash mismatch"):
            validate_project(self.project, assets)

    def test_missing_custom_procedure_is_rejected(self):
        project = deepcopy(self.project)
        call = next(block for target in project["targets"] for block in target["blocks"].values()
                    if block["opcode"] == "procedures_call")
        call["mutation"]["proccode"] = "missing procedure" + " %s" * len(call["inputs"])
        with self.assertRaisesRegex(ValidationError, "undefined procedure"):
            validate_project(project, self.assets)

    def test_generation_is_reproducible(self):
        from ecosystem.project import generate
        second = Path(self.directory.name) / "second.sb3"
        generate(SOURCE, second)
        self.assertEqual(self.output.read_bytes(), second.read_bytes())


if __name__ == "__main__":
    unittest.main()
