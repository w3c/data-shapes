# SRL to SPARQL CONSTRUCT: translation examples

Examples for the rule-to-query translation of
[`../ast-to-construct.html`](../ast-to-construct.html)
(the note "Translation of SPARQL-RL to SPARQL"; issue
[#1303](https://github.com/w3c/data-shapes/issues/1303)).
The text-level translation of
[`../text-to-construct.html`](../text-to-construct.html) produces the same
queries.

Each example is a set of files with the same base name:

* `exNN-name.srl` — a rule set containing one SPARQL-RL rule;
* `exNN-name.rq`  — the SPARQL 1.2 `CONSTRUCT` query it translates to;
* `exNN-name-data.ttl` — sample data to run the query over. For
  `ex05-not-ground` and `ex06-where-ground`, where the base graph differs
  from the default graph, it is a TriG dataset, `exNN-name-data.trig`,
  with the base graph as the named graph `<urn:srl:base-graph>`.

Where `exNN-name.rq` applies a simplification, `exNN-name-basic.rq` is the
output of the algorithm with no simplifications applied; it produces the
same graph.

To run an example with Apache Jena:

    arq --data ex01-patterns-data.ttl --query ex01-patterns.rq

`manifest.ttl` lists the pairs as `srlt:RulesPositiveTranslationTest`
entries: `mf:action` is the rule file, `mf:result` the query file.

Executing the query computes `evalRule(R, G, GD)` for that rule
(`index.html#eval-rule`): one application of the rule, as performed
repeatedly by rule set evaluation. Every translated query is executed over
the same dataset — it is not chosen per rule:

* the default graph is the graph an ordinary rule body matches — the
  evaluation graph `GE` during rule set evaluation;
* the named graph `<urn:srl:base-graph>` holds the base graph `G0`.
  A `NOT GROUND` element, and the whole body of a `WHERE GROUND` rule,
  reach the base graph through a `GRAPH` clause in the query.

The queries show the simplified output of the algorithm: the outermost
scope-closing group is elided when nothing follows it, and the key
sub-query is omitted where every key is bound inside the group pattern
(the "Simplifications" section).

| Example           | Demonstrates                                                |
|-------------------|-------------------------------------------------------------|
| ex01-patterns     | triple patterns: token-for-token                            |
| ex02-filter       | `FILTER` in place                                           |
| ex03-not          | `NOT` → `FILTER NOT EXISTS`                                 |
| ex04-not-scope    | `NOT` in place; a variable local to the negation body       |
| ex05-not-ground   | `NOT GROUND` → `GRAPH` over the base graph; with `SET`      |
| ex06-where-ground | `WHERE GROUND` → the whole body inside `GRAPH` over the base graph |
| ex07-set          | `SET` → `BIND` + `FILTER(BOUND(..))`                        |
| ex08-set-scope    | triple patterns after `SET`: the written `closeGroupPattern`              |
| ex09-bnode-head   | head blank node: fresh blank node per solution              |
| ex10-bnode-body   | body blank nodes copied unchanged                           |
| ex11-path-seq     | a sequence path, `/`                                        |
| ex12-path-inverse | an inverse path, `^`                                        |
| ex13-path         | a sequence and an inverse together                          |
| ex14-path-inverse-seq | an inverse of a sequence, `^(:p1/:p2)`                  |
| ex15-group        | `GROUP BY` → sub-`SELECT`; aggregation-error guard          |
| ex16-group-nokeys | keyless `GROUP`: the implicit group, no `GROUP BY`          |
| ex17-group-distinct | the `[]` form → `SELECT DISTINCT` over the keys           |
| ex18-group-outer-key | a key used, but not bound, in the group pattern: the key sub-query |
