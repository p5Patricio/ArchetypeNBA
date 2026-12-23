"""Layering rules: no import cycles between services, pure analytics, repositories below services."""
import ast
from pathlib import Path

import pytest

APP = Path(__file__).resolve().parent.parent / "app"


def _imports(path):
    """Every ``app.*`` module imported anywhere in the file, lazy imports included."""
    found = set()
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            found.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            found.add(node.module)
            found.update(f"{node.module}.{alias.name}" for alias in node.names)
    return {name for name in found if name.startswith("app.")}


def _modules():
    return {
        "app." + ".".join(path.relative_to(APP).with_suffix("").parts): _imports(path)
        for path in APP.rglob("*.py")
        if path.name != "__init__.py"
    }


@pytest.mark.parametrize(
    "layer,forbidden",
    [
        ("app.analytics.", ("app.services", "app.repositories", "app.api", "app.deps", "app.models")),
        ("app.repositories.", ("app.services", "app.api")),
        ("app.services.", ("app.api",)),
    ],
)
def test_layers_only_import_downwards(layer, forbidden):
    leaks = sorted(
        f"{module} -> {name}"
        for module, imports in _modules().items() if module.startswith(layer)
        for name in imports if name.startswith(forbidden)
    )
    assert leaks == []


def test_modules_have_no_import_cycle_even_through_lazy_imports():
    graph = _modules()
    state, cycles = {}, []

    def visit(module, trail):
        state[module] = "open"
        for name in sorted(graph[module] & graph.keys()):
            if state.get(name) == "open":
                cycles.append(" -> ".join([*trail[trail.index(name):], name]))
            elif name not in state:
                visit(name, [*trail, name])
        state[module] = "done"

    for module in sorted(graph):
        if module not in state:
            visit(module, [module])
    assert cycles == []
