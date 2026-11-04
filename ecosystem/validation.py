"""Structural checks for generated Scratch 3 archives, using only the stdlib.

Run ``python -m ecosystem.validation path/to/project.sb3`` to inspect a saved
archive. Validation never changes the project or its assets.
"""
from __future__ import annotations

import argparse
from collections import Counter
from collections.abc import Mapping
import hashlib
import json
from pathlib import Path
import re
import zipfile


class ValidationError(ValueError):
    """A project is not a complete, internally consistent Scratch program."""


CORE_PREFIXES = {
    "argument", "control", "data", "event", "looks", "motion", "operator",
    "procedures", "sensing", "sound",
}
HATS = {
    "event_whenflagclicked", "event_whenkeypressed",
    "event_whenthisspriteclicked", "event_whenstageclicked",
    "event_whenbackdropswitchesto", "event_whengreaterthan",
    "event_whenbroadcastreceived", "control_start_as_clone",
    "procedures_definition",
}
PLACEHOLDER_OPCODES = {"placeholder", "todo", "unimplemented", "noop", "stub"}


def _require(condition, where, message):
    if not condition:
        raise ValidationError(f"{where}: {message}")


def _argument_list(mutation, key, where):
    value = mutation.get(key)
    _require(isinstance(value, str), where, f"mutation {key} must be JSON text")
    try:
        value = json.loads(value)
    except (ValueError, TypeError) as exc:
        raise ValidationError(f"{where}: invalid mutation {key}") from exc
    _require(isinstance(value, list), where, f"mutation {key} must encode a list")
    return value


def _procedure_signature(block, where):
    mutation = block.get("mutation")
    _require(isinstance(mutation, dict), where, "procedure mutation is missing")
    code = mutation.get("proccode")
    _require(isinstance(code, str) and bool(code.strip()), where, "procedure code is missing")
    ids = _argument_list(mutation, "argumentids", where)
    _require(all(isinstance(x, str) and x for x in ids), where, "argument IDs must be nonempty strings")
    _require(len(set(ids)) == len(ids), where, "duplicate argument IDs")
    _require(len(re.findall(r"%[snb]", code)) == len(ids), where, "procedure code/argument count mismatch")
    return code, ids


def _storage_ids(target, kind, where):
    values = target.get(kind)
    _require(isinstance(values, dict), where, f"{kind} must be a dictionary")
    for ident, value in values.items():
        _require(isinstance(ident, str) and bool(ident), where, f"invalid {kind} ID")
        _require(isinstance(value, list) and len(value) >= 2 and isinstance(value[0], str), where,
                 f"invalid {kind} entry {ident!r}")
        if kind == "lists":
            _require(isinstance(value[1], list), where, f"list {value[0]!r} has no item list")
    return values


def _validate_target(target, stage, extensions):
    name = target["name"]
    where = f"target {name!r}"
    blocks = target.get("blocks")
    _require(isinstance(blocks, dict), where, "blocks must be a dictionary")
    variables = dict(stage.get("variables", {}))
    variables.update(_storage_ids(target, "variables", where))
    lists = dict(stage.get("lists", {}))
    lists.update(_storage_ids(target, "lists", where))
    broadcasts = dict(stage.get("broadcasts", {}))
    broadcasts.update(target.get("broadcasts", {}))
    incoming = Counter()
    edges = {ident: [] for ident in blocks}
    roots = []
    prototypes = {}
    required_extensions = set()

    def symbol(kind, value, location):
        table = {"VARIABLE": variables, "LIST": lists, "BROADCAST_OPTION": broadcasts}[kind]
        _require(isinstance(value, list) and len(value) >= 2, location, f"invalid {kind} field")
        label, ident = value[:2]
        _require(ident in table, location, f"unknown {kind} ID {ident!r}")
        expected = table[ident] if kind == "BROADCAST_OPTION" else table[ident][0]
        _require(label == expected, location, f"{kind} name does not match ID {ident!r}")

    def reference(owner, ref, location):
        _require(isinstance(ref, str) and ref in blocks, location, f"unknown block reference {ref!r}")
        child = blocks[ref]
        _require(isinstance(child, dict), location, f"block {ref!r} is malformed")
        _require(child.get("parent") == owner, location,
                 f"block {ref!r} parent {child.get('parent')!r} does not match {owner!r}")
        incoming[ref] += 1
        edges[owner].append(ref)

    def input_value(owner, value, location):
        if isinstance(value, str):
            reference(owner, value, location)
            return
        _require(isinstance(value, list) and len(value) >= 2, location, "invalid input value")
        primitive = value[0]
        _require(isinstance(primitive, int) and not isinstance(primitive, bool) and 4 <= primitive <= 13,
                 location, f"unknown literal type {primitive!r}")
        if primitive in (11, 12, 13):
            _require(len(value) >= 3, location, "symbol literal is missing its ID")
            symbol({11: "BROADCAST_OPTION", 12: "VARIABLE", 13: "LIST"}[primitive], value[1:3], location)

    for ident, block in blocks.items():
        location = f"{where}, block {ident!r}"
        _require(isinstance(ident, str) and bool(ident), where, "block IDs must be nonempty strings")
        _require(isinstance(block, dict), location, "block must be a dictionary")
        opcode = block.get("opcode")
        _require(isinstance(opcode, str) and bool(opcode), location, "opcode is missing")
        _require(opcode.lower() not in PLACEHOLDER_OPCODES and "placeholder" not in opcode.lower(),
                 location, "unimplemented placeholder block")
        prefix = opcode.split("_", 1)[0]
        if prefix not in CORE_PREFIXES:
            _require(prefix in extensions, location, f"required extension {prefix!r} is not declared")
            required_extensions.add(prefix)
        _require(isinstance(block.get("shadow"), bool), location, "shadow flag must be boolean")
        _require(isinstance(block.get("topLevel"), bool), location, "topLevel flag must be boolean")
        if block["topLevel"]:
            _require(block.get("parent") is None and not block["shadow"], location, "invalid top-level parent/shadow")
            _require(opcode in HATS or (prefix in extensions and "when" in opcode), location,
                     "top-level block must be an event hat or procedure definition")
            roots.append(ident)
        else:
            _require(isinstance(block.get("parent"), str) and block["parent"] in blocks,
                     location, "non-top-level block has no valid parent")
        if block.get("next") is not None:
            reference(ident, block["next"], location + ".next")
        inputs = block.get("inputs")
        _require(isinstance(inputs, dict), location, "inputs must be a dictionary")
        for key, value in inputs.items():
            inp = location + f".inputs[{key!r}]"
            _require(isinstance(value, list) and len(value) in (2, 3), inp, "invalid input tuple")
            mode = value[0]
            _require(mode in (1, 2, 3) and not isinstance(mode, bool), inp, "unknown input mode")
            _require(len(value) == (3 if mode == 3 else 2), inp, "input mode/length mismatch")
            for child in value[1:]:
                input_value(ident, child, inp)
        fields = block.get("fields")
        _require(isinstance(fields, dict), location, "fields must be a dictionary")
        _require("PROC" not in fields, location, "uncompiled procedure placeholder")
        for kind, value in fields.items():
            _require(isinstance(value, list) and len(value) >= 1, location, f"invalid {kind} field")
            if kind in ("VARIABLE", "LIST", "BROADCAST_OPTION"):
                symbol(kind, value, location)
        if opcode == "procedures_prototype":
            code, ids = _procedure_signature(block, location)
            _require(code not in prototypes, location, f"duplicate procedure {code!r}")
            _require(set(inputs) == set(ids), location, "prototype inputs do not match argument IDs")
            names = _argument_list(block["mutation"], "argumentnames", location)
            defaults = _argument_list(block["mutation"], "argumentdefaults", location)
            _require(len(names) == len(ids) == len(defaults), location, "prototype argument metadata count mismatch")
            _require(all(isinstance(x, str) and x for x in names) and len(set(names)) == len(names),
                     location, "prototype argument names must be unique nonempty strings")
            parent = blocks.get(block.get("parent"), {})
            _require(parent.get("opcode") == "procedures_definition", location, "prototype has no procedure definition")
            _require(parent.get("inputs", {}).get("custom_block") == [1, ident], location,
                     "definition does not own this prototype")
            prototypes[code] = (ids, names, ident)
        if opcode == "procedures_definition":
            custom = inputs.get("custom_block")
            _require(isinstance(custom, list) and len(custom) == 2 and custom[0] == 1
                     and isinstance(custom[1], str) and blocks.get(custom[1], {}).get("opcode") == "procedures_prototype",
                     location, "definition has no procedure prototype")

    for ident, block in blocks.items():
        location = f"{where}, block {ident!r}"
        expected_incoming = 0 if block["topLevel"] else 1
        _require(incoming[ident] == expected_incoming, location,
                 f"expected {expected_incoming} owning references, found {incoming[ident]}")
        if block["opcode"] == "procedures_call":
            code, ids = _procedure_signature(block, location)
            _require(code in prototypes, location, f"undefined procedure {code!r}")
            _require(ids == prototypes[code][0], location, "call argument IDs differ from prototype")
            _require(set(block["inputs"]) == set(ids), location, "call inputs do not match argument IDs")
    visited = set()
    stack = roots[:]
    while stack:
        ident = stack.pop()
        _require(ident not in visited, where, f"block graph cycle or shared block {ident!r}")
        visited.add(ident)
        stack.extend(edges[ident])
    _require(len(visited) == len(blocks), where, f"orphaned or cyclic blocks: {sorted(set(blocks) - visited)[:5]}")
    return len(blocks), len(prototypes), required_extensions


def validate_project(project: dict, assets: Mapping[str, bytes]) -> dict:
    """Raise :class:`ValidationError` on invalid references or missing assets.

    ``assets`` maps archive filenames to their bytes (``project.json`` may be
    included). The returned counts are useful for generation logs and CI.
    """
    _require(isinstance(project, dict), "project", "project must be a dictionary")
    targets = project.get("targets")
    _require(isinstance(targets, list) and bool(targets), "project", "targets are missing")
    _require(all(isinstance(t, dict) for t in targets), "project", "invalid target")
    names = [t.get("name") for t in targets]
    _require(all(isinstance(n, str) and n for n in names), "project", "target names must be nonempty strings")
    _require(len(set(names)) == len(names), "project", "duplicate target names")
    _require(all(isinstance(t.get("isStage"), bool) for t in targets), "project", "isStage flag must be boolean")
    stages = [t for t in targets if t["isStage"]]
    _require(len(stages) == 1, "project", "exactly one Stage is required")
    stage = stages[0]
    _storage_ids(stage, "variables", "Stage")
    _storage_ids(stage, "lists", "Stage")
    extensions = project.get("extensions", [])
    _require(isinstance(extensions, list) and all(isinstance(x, str) and x for x in extensions),
             "project", "extensions must be a list of names")
    _require(len(set(extensions)) == len(extensions), "project", "duplicate extensions")
    _require(isinstance(assets, Mapping), "project", "assets must map filenames to bytes")
    block_count = procedure_count = costume_count = sound_count = 0
    required_extensions = set()
    referenced_assets = set()
    for target in targets:
        count, procedures, required = _validate_target(target, stage, set(extensions))
        block_count += count
        procedure_count += procedures
        required_extensions.update(required)
        for kind in ("costumes", "sounds"):
            media = target.get(kind)
            _require(isinstance(media, list), target["name"], f"{kind} must be a list")
            for asset in media:
                where = f"target {target['name']!r}, {kind}"
                _require(isinstance(asset, dict), where, "asset metadata must be a dictionary")
                asset_id, data_format = asset.get("assetId"), asset.get("dataFormat")
                _require(isinstance(asset_id, str) and re.fullmatch(r"[0-9a-f]{32}", asset_id),
                         where, "assetId must be an MD5 digest")
                _require(isinstance(data_format, str) and bool(data_format), where, "asset dataFormat is missing")
                filename = f"{asset_id}.{data_format}"
                _require(asset.get("md5ext") == filename, where, "asset md5ext differs from ID/format")
                _require(filename in assets, where, f"missing asset {filename}")
                raw = assets[filename]
                _require(isinstance(raw, (bytes, bytearray)), where, f"asset {filename} is not bytes")
                _require(hashlib.md5(raw).hexdigest() == asset_id, where, f"asset hash mismatch: {filename}")
                referenced_assets.add(filename)
            if kind == "costumes":
                costume_count += len(media)
                current = target.get("currentCostume")
                _require(bool(media) and isinstance(current, int) and not isinstance(current, bool)
                         and 0 <= current < len(media), target["name"], "invalid current costume")
            else:
                sound_count += len(media)
    return {"targets": len(targets), "blocks": block_count, "procedures": procedure_count,
            "costumes": costume_count, "sounds": sound_count, "assets": len(referenced_assets),
            "extensions": sorted(required_extensions)}


def validate_archive(path: Path | str) -> dict:
    """Read an SB3, check ZIP integrity and duplicate names, then validate it."""
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        _require(len(names) == len(set(names)), str(path), "duplicate archive entry")
        bad = archive.testzip()
        _require(bad is None, str(path), f"corrupt ZIP entry {bad!r}")
        _require("project.json" in names, str(path), "archive has no project.json")
        project = json.loads(archive.read("project.json"))
        return validate_project(project, {name: archive.read(name) for name in names if name != "project.json"})


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path, help="Scratch 3 (.sb3) archive")
    args = parser.parse_args(argv)
    try:
        report = validate_archive(args.project)
    except (ValidationError, zipfile.BadZipFile, OSError, ValueError) as exc:
        parser.exit(1, f"Validation failed: {exc}\n")
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
