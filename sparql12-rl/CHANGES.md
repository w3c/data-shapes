# SPARQL-RL - CHANGELOG

This document records major changes and new material that would be of interest to
implementers.

It is not a comprehensive list of changes to the specification.

This file is temporary while the specification is in-development — it is not
intended for publication.

## 2026-12-31
Add an abstract synatx grammar.

## 2026-12-14
Provide a possible translation from SPARQL-RL to SPARQL Query CONSTRUCT.
Example translations provided.

## 2026-12-03
Add restrictions on blank node labels to align with the SPARQL Query
blank node rule that blank nodes cannot be mentioned in more than one
basic graph pattern.

## 2026-11-19
Rename `NOT DATA` as `NOT GROUND`.
Rename `WHERE DATA` as `WHERE GROUND`.

## 2026-11-10
New well-formedness condition. Variable names are not reused in a rule.
`vars` is renamed `inScope`.
Well-formedness now has`inUse` to track inner pattern usage.
See https://github.com/w3c/data-shapes/issues/690

## 2026-10-20
Add `GROUP` and aggregation functions, `COUNT`, `MIN`, `MAX` and `SUM`.

## 2026-10-01
Rule templates that involve triple terms which have a variable can lead to unsafe rules.
See example https://github.com/w3c/data-shapes/issues/1293

## 2026-08-19
Move from "SHACL 1.2 Rules" to "SPARQL 12 RL" / SPARQL-RL.
Move tests to `shacl12-test-suite/tests/sparql-rl/`
Change test namespace to `PREFIX srlt: <http://www.w3.org/ns/sparql-rl-tests#>`
Change root test manifest to `manifest-sparql-rl.ttl`

## 2026-08-12
IMPORTS is now optional, and if provided it may be only partial
Remove RDF syntax.
Media type is "application/sparql-rl"
Evaluation for NOT DATA and WHERE DATA
"FOR ?var IN <shape>" removed

## 2026-07-18
GH-1074
Syntax for FOR ?var IN <shape> (grammar change)

## 2026-07-16
Removed sections of at-risk abbreviation (grammar change) and at-risk tuples.

## 2026-07-07
Grammar: add NOT DATA and WHERE DATA in preparation for grounded patterns
(GH-960 Default triples)

## 2026-07-07
Rewrite of the SRL grammar so that the three areas (data, head templates and
body patterns) each have specific syntax productions.

  Data blocks do not variables, and do not have paths.
  Head templates have variables, but do not have paths.
  Body patterns have variables and paths.

## 2026-07-01 Start change log
