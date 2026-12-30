"""Generate compact JSON-LD fragments with Kurra and PyLD.

Requires ``kurra`` on PATH and the ``PyLD`` Python package. Run from any working
directory, optionally passing filenames relative to this examples directory.
The fragments omit the shared context and outer graph wrapper. Source Turtle
files are left unchanged.

Shared prefixes are merged only into temporary inputs. Outputs omit @context and 
@graph wrappers and are meant to be read with _prefixes.jsonld. Embedded SPARQL 
prefix declarations are kept.


import argparse
import json
import re
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from pyld import jsonld

# Use the shared example context for both parsing and compaction.
CONTEXT = json.loads(
    (Path(__file__).resolve().parent / "_prefixes.jsonld").read_text(encoding="utf-8")
)
PREFIXES = "".join(f"PREFIX {prefix}: <{iri}>\n" for prefix, iri in CONTEXT.items())
# Additional Turtle defaults used by the Prez example; these are not part of
# the shared JSON-LD context, so their IRIs remain expanded in the output.
PREFIXES += """\
PREFIX schema: <https://schema.org/>
"""

EXAMPLES = Path(__file__).resolve().parent
ROOT = EXAMPLES.parent
DIRECTORIES = ("alignments", "conventions", "examples", "null-profiles")
PREFIX_FILE = EXAMPLES / "_prefixes.ttl"
CONTEXT_FILE = EXAMPLES / "_prefixes.jsonld"
SPARQL_EXAMPLES = {"conv-sparql.ttl", "conv-sparql-rl.ttl"}

# Protect strings, comments and IRIs when recognizing real Turtle directives.
TOKENS = re.compile(
    r"(?P<prefix>^[ \t]*(?:@prefix|PREFIX)[ \t]+"
    r"(?P<name>[A-Za-z_][\w.-]*|):[ \t]*<(?P<namespace>[^>\r\n]*)>"
    r"[ \t]*\.?[ \t]*(?:\r?\n)?)"
    r'|(?P<string>"""(?:\\.|(?!""").)*"""|\'\'\'(?:\\.|(?!\'\'\').)*\'\'\''
    r'|"(?:\\.|[^"\\\r\n])*"|\'(?:\\.|[^\'\\\r\n])*\')'
    r"|(?P<comment>\#[^\r\n]*)|(?P<iri><[^<>\r\n]*>)",
    re.MULTILINE | re.DOTALL,
)


def prefix_mappings(content: str) -> dict[str, str]:
    """Read declarations outside strings and comments."""
    return {
        match["name"]: match["namespace"]
        for match in TOKENS.finditer(content)
        if match["prefix"] is not None
    }


def strip_shared_prefixes(content: str, shared: dict[str, str]) -> str:
    """Remove shared declarations, preserving prefixes inside literal strings."""

    def replace(match: re.Match[str]) -> str:
        if match["prefix"] is not None and match["name"] in shared:
            if shared[match["name"]] != match["namespace"]:
                raise ValueError(f"Conflicting shared prefix: {match['name']}:")
            return ""
        return match[0]

    return TOKENS.sub(replace, content).lstrip("\r\n")


def protect_multiline_literals(content: str) -> str:
    """Protect literal blank lines from Kurra's line-oriented input cleanup."""

    def replace(match: re.Match[str]) -> str:
        if match["string"] is not None:
            return match[0].replace("\r", r"\r").replace("\n", r"\n")
        return match[0]

    return TOKENS.sub(replace, content)


def run_kurra(executable: str, *arguments: str) -> None:
    """Require successful formatting/conversion."""
    subprocess.run([executable, "file", "reformat", *arguments], check=True)


def snippet(document: dict) -> dict | list:
    """Extract graph contents, including the single-node compaction case."""
    if "@graph" in document:
        return document["@graph"]
    return {key: value for key, value in document.items() if key != "@context"}


def compact_fragment(document: dict | list) -> str:
    """Compact JSON-LD and omit only its context and outer graph wrapper."""
    compacted = jsonld.compact(document, {"@context": CONTEXT})
    compacted.pop("@context", None)
    if set(compacted) == {"@graph"}:
        nodes = compacted["@graph"]
    else:
        nodes = [compacted] if compacted else []
    fragment = ",\n".join(
        json.dumps(node, ensure_ascii=False, indent=2) for node in nodes
    )
    return fragment + "\n" if fragment else ""


def main() -> None:
    """Convert selected RDF examples, or all examples when none are specified."""
    examples = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "sources",
        nargs="*",
        type=Path,
        help="Turtle filenames relative to the examples directory (default: all)",
    )
    args = parser.parse_args()
    sources = sorted(
        {(examples / source).resolve() for source in args.sources}
        if args.sources
        else examples.rglob("*.ttl")
    )
    for source in sources:
        if (
            not source.is_relative_to(examples)
            or source.suffix != ".ttl"
            or not source.is_file()
        ):
            parser.error(f"Expected a Turtle file within {examples}: {source}")
    converted = 0
    with TemporaryDirectory(prefix="shacl-jsonld-") as temporary:
        merged = Path(temporary) / "merged.ttl"
        expanded = Path(temporary) / "expanded.jsonld"
        for source in sources:
            if source.name == "_prefixes.ttl":
                print(f"Skipped {source.name}: prefix declarations, not an RDF example")
                continue
            if source.parent == examples and source.name in SPARQL_EXAMPLES:
                print(f"Skipped {source.name}: SPARQL syntax, not RDF")
                continue
            # Resolve relative IRIs against the published example location,
            # rather than leaking a temporary or local filesystem path.
            base = (
                "https://www.w3.org/TR/shacl12-profiling/examples/"
                + source.relative_to(examples).as_posix()
            )
            # Escape literal newlines: Kurra otherwise strips blank lines
            # inside multiline strings before parsing Turtle.
            content = re.sub(
                r'"""(?:\\.|(?!""").)*"""|\'\'\'(?:\\.|(?!\'\'\').)*\'\'\'',
                lambda match: match[0].replace("\n", r"\n"),
                source.read_text(encoding="utf-8"),
                flags=re.DOTALL,
            )
            merged.write_text(
                f"BASE <{base}>\n" + PREFIXES + "\n" + content,
                encoding="utf-8",
            )
            destination = source.with_suffix(".jsonld")
            subprocess.run(
                [
                    "kurra",
                    "file",
                    "reformat",
                    str(merged),
                    "-f",
                    "json-ld",
                    "-t",
                    str(CONTEXT_FILE),
                    "-o",
                    str(output),
                )
                document = json.loads(output.read_text(encoding="utf-8"))
                # RDF graph iteration order and anonymous-node IDs vary between
                # runs. Normalize them before the final Kurra compaction so
                # repeated conversions do not create meaningless file changes.
                normalized = jsonld.normalize(
                    document,
                    {"algorithm": "URDNA2015", "format": "application/n-quads"},
                )
                canonical.write_text(
                    json.dumps(jsonld.from_rdf(normalized)), encoding="utf-8"
                )
                run_kurra(
                    args.kurra,
                    str(canonical),
                    "-f",
                    "json-ld",
                    "--output-filename",
                    str(expanded),
                ],
                check=True,
            )
            fragment = compact_fragment(
                json.loads(expanded.read_text(encoding="utf-8"))
            )
            destination.write_text(fragment, encoding="utf-8")
            converted += 1
            print(f"Created {destination.relative_to(examples)}")
    print(f"Converted {converted} RDF files")


if __name__ == "__main__":
    main()
