# SPARQL-RL Abstract Syntax Grammar

The abstract syntax is the logical structure of a SPARQL-RL rule set.
It is the structure over which well-formedness, rule dependency,
stratification and rule set evaluation are defined.

This document gives the abstract syntax as a set of productions.
The component names are those used in the Component Notation table of
section 4.1 of the specification: `negation.inner` is the `inner`
component of a negation element, `aggfunc.distinct` is the `distinct`
component of an aggregation function, and so on.

## 1. SPARQL-RL Abstract Syntax

```
X ::= ...          the definition of syntactic category X
A | B              alternatives
A*                 a sequence of zero or more A; order is significant
A+                 a sequence of one or more A; order is significant
A?                 zero or one A
{ A }              a set of A; no order, no duplicates
( A, B, C )        a tuple
name(f: T, ...)    a construct with named components
# ...              a comment
```

Names in `CamelCase` are syntactic categories.
Names in `lowerCamelCase` are constructors.
Quoted items, such as `'COUNT'` and `'*'`, are themselves the values.

[Terms](https://www.w3.org/TR/rdf12-concepts/#dfn-rdf-term),
[triples](https://www.w3.org/TR/rdf12-concepts/#dfn-rdf-triple) and
[triple terms](https://www.w3.org/TR/rdf12-concepts/#dfn-triple-term)
are those of RDF 1.2 [RDF12-CONCEPTS].
A [variable](https://www.w3.org/TR/sparql12-query/#defn_QueryVariable)
is that of SPARQL 1.2 Query [SPARQL12-QUERY].
Variables are disjoint from RDF terms. `?x` and `$x` denote the same
variable.

```
IRI                # an RDF IRI
Literal            # an RDF literal
BlankNode          # an RDF blank node
Var                # a variable

RDFTerm     ::= IRI | Literal | BlankNode | TripleTerm

TripleTerm  ::= ( IRI | BlankNode, IRI, RDFTerm )
Triple      ::= ( IRI | BlankNode, IRI, RDFTerm )

Graph       ::= { Triple }          # an RDF graph

Boolean            # true or false
```

```
TermPattern        ::= RDFTerm | Var | TripleTermPattern
TripleTermPattern  ::= ( TermPattern, IRI | Var, TermPattern )

TriplePattern      ::= ( TermPattern, IRI | Var, TermPattern )
TripleTemplate     ::= ( TermPattern, IRI | Var, TermPattern )

# A TripleTermPattern in which no variable occurs is a TripleTerm,
#   and so is also an RDFTerm.
# A TriplePattern or TripleTemplate in which neither a variable nor
#   a blank node occurs is a Triple.
```

```
Expr ::= RDFTerm
       | Var
       | op( Expr* )

# op is a function or a functional form.
```

```
RuleElement ::= TriplePatternElem
              | FilterElem
              | NegationElem
              | AssignmentElem
              | GroupElem

TriplePatternElem   ::= triplePattern( TriplePattern )

FilterElem          ::= filter( expr: Expr )

AssignmentElem      ::= assign( var: Var, expr: Expr )

NegationElem        ::= negation( inner:      NegationBodyElement*,
                                  evalground: Boolean )

NegationBodyElement ::= TriplePatternElem | FilterElem

GroupElem           ::= group( keys:         { Var },
                               pattern:      GroupPatternElement*,
                               aggregations: AggregationAssignment* )

GroupPatternElement ::= TriplePatternElem | FilterElem | AssignmentElem

AggregationAssignment ::= aggregation( variable: Var,
                                       function: AggregationFunction )

AggregationFunction   ::= aggfunc( name:     AggregationName,
                                   argument: Var | '*',
                                   distinct: Boolean )

AggregationName       ::= 'COUNT' | 'MIN' | 'MAX' | 'SUM'

# negation.evalground is true for a negation element that matches
#   only the base graph.
# The elements of a sequence of rule elements are labeled starting
#   at 1.
# Only the aggregation function named 'COUNT' can have
#   aggfunc.argument of '*', or aggfunc.distinct of true.
```

```
RuleHead ::= TripleTemplate*
RuleBody ::= RuleElement*

Rule ::= rule( head:       RuleHead,
               body:       RuleBody,
               evalground: Boolean,
               id:         ( IRI | BlankNode )? )

RuleSet ::= ruleset( rules:   { Rule },
                     data:    Graph,
                     imports: { IRI } )

# rule.evalground is true for a rule whose body is matched only
#   against the base graph.
# rule.id identifies a rule; it is optional.
# ruleset.data is the RDF graph of the data of the rule set.
# ruleset.imports are the IRIs of the rule sets to be included
#   during evaluation.
# A resolved rule set is a rule set where ruleset.imports is empty.
```

`ruleset.data` is a single RDF graph. Every `DATA` block of the
concrete syntax contributes its triples to that one graph; the
division of the data into blocks is not part of the abstract syntax.
It is `ruleset.data` that is used in the evaluation of a rule set,
as the graph `D`.

A text version of this grammar is available in
[`abstract-syntax.txt`](abstract-syntax.txt).

## 2. Correspondence with the concrete syntax

Informative; for orientation only. There is no normative mapping from
the concrete syntax to the abstract syntax.

| Abstract syntax | Grammar production |
| --- | --- |
| `RuleSet` | [1] `RuleSet` |
| `Rule` | [11] `Rule` |
| `rule.id` | [11] `Rule`, the optional `iri` |
| `rule.evalground` | [11] `Rule`, `WHERE GROUND` |
| `RuleHead` | [13] `HeadTemplate` |
| `RuleBody` | [14] `BodyPattern` |
| `ruleset.data` | [12] `Data`, every block |
| `ruleset.imports` | [10] `ImportsDecl` |
| `TriplePatternElem` | [66] `BodyTriplesBlock` |
| `FilterElem` | [16] `Filter` |
| `NegationElem` | [18] `Negation` |
| `negation.evalground` | [18] `Negation`, `NOT GROUND` |
| `negation.inner` | [19] `NegationPattern` |
| `AssignmentElem` | [21] `Assignment` |
| `GroupElem` | [22] `GroupAggregate` |
| `group.keys` | [25] `ListVars` |
| `group.pattern` | [23] `GroupPattern` |
| `group.aggregations` | [26] `AggregationAssignments` |
| `AggregationAssignment` | [27] `AggregationAssignment` |
| `AggregationFunction` | [28] `AggregationFunction` |
| `TripleTemplate` | [53] `TriplesBlockTemplate` |
| `TriplePattern` | [67] `TriplesBlockPattern` |
| `Triple` | [30] `DataTriplesBlock` |
| `Expr` | [108] `Expression` |

A production of the concrete syntax that covers a triples block, a
property list or an object list gives rise to a sequence of triples,
triple patterns or triple templates, not to a single one.

The following forms of the concrete syntax do not appear in the
abstract syntax. They are resolved when a rule set is read.

| Concrete syntax | Resolution |
| --- | --- |
| `BASE`, `PREFIX` | IRIs are absolute IRIs in the abstract syntax. |
| `VERSION` | A declaration about the rule set, not part of its structure. |
| `a` | `rdf:type`. |
| Property paths | Paths use only `/` and `^` and are expanded into triple patterns. |
| Collections, `( ... )` | Expanded into triples using `rdf:first` and `rdf:rest`. |
| Blank node property lists, `[ ... ]` | Expanded into triples with a blank node as subject; the blank node takes the place of the form. |
| Reifiers `~`, reified triples `<< >>`, annotations `{\| \|}` | Expanded into triples using `rdf:reifies`. |
| Literal forms | Written as RDF literals. |
| `.`, `;`, `,` | Punctuation of triples blocks. |

## 3. What the abstract syntax does not express

The following are conditions on, or notions derived from, the abstract
syntax; they are defined in the specification and are not part of the
productions above.

* Well-formedness: that a variable has a value before it is used, is
  not given a value twice, and that blank nodes are localized to a
  single triple pattern block (specification, section 4.2).

* Run-once rule and general rule: a rule is a run-once rule if its
  body has an assignment element or a group element, or a triple
  template of its head has a blank node or a template for a triple
  term in which a variable occurs (specification, section 4.1).

* Rule dependency, the dependency graph, and stratification
  (specification, sections 4.3 and 4.4).

* Imports processing, which produces a resolved rule set
  (specification, section 4.5).
