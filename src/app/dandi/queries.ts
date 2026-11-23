// Stored queries for /dandi: the DANDI archive's dandisets and, where loaded,
// their assets and subjects. The data is DANDI's own metadata (dandischema
// JSON-LD turned into RDF by dandi_metadata/ in the models workspace): classes
// and properties in dandi: and schema:, IRIs http://dandiarchive.org/dandiset/<id>
// (version-free, pav:hasCurrentVersion -> <id>/<version>) and
// http://dandiarchive.org/asset/<uuid>. Run as stored queries, like
// ../browse/queries.ts: {{graph}} is the page's graph, {{dandiset}} a
// version-free dandiset IRI. The Patch-seq queries also read the Patch-seq data
// and the links between the two (schema:sameAs from a Patch-seq recording to its
// DANDI asset and from a donor to its DANDI subject, made by
// models/patchseq/rdf/make_dandi_links.py), which are in the same graph: a stored
// query reads only {{graph}}, the graph the query service checks access for.

const PREFIXES = `PREFIX dandi: <http://schema.dandiarchive.org/>
PREFIX schema: <http://schema.org/>
PREFIX pav: <http://purl.org/pav/>
PREFIX prov: <http://www.w3.org/ns/prov#>
PREFIX bican: <https://identifiers.org/brain-bican/vocab/>
PREFIX epi: <https://identifiers.org/brain-bican/vocab/draft/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>`;

export const LIMITS = { DANDISETS: 5000, ASSETS: 2000, SUBJECTS: 2000, PATCHSEQ: 2000 };

// Every dandiset with its current version and the archive's summary of its
// assets (species, approach, data standard, counts and size).
export const DANDISETS_QUERY = `${PREFIXES}
SELECT ?dandiset ?identifier ?name ?version ?files ?subjects ?bytes ?created ?published
       (GROUP_CONCAT(DISTINCT ?speciesName; separator="; ") AS ?species)
       (GROUP_CONCAT(DISTINCT ?approachName; separator="; ") AS ?approach)
       (GROUP_CONCAT(DISTINCT ?standardName; separator="; ") AS ?standard)
WHERE {
  GRAPH <{{graph}}> {
    ?dandiset pav:hasCurrentVersion ?v ; schema:identifier ?identifier .
    ?v schema:name ?name ; schema:version ?version ; dandi:assetsSummary ?summary .
    OPTIONAL { ?summary dandi:numberOfFiles ?files }
    OPTIONAL { ?summary dandi:numberOfSubjects ?subjects }
    OPTIONAL { ?summary dandi:numberOfBytes ?bytes }
    OPTIONAL { ?v schema:dateCreated ?created }
    OPTIONAL { ?v schema:datePublished ?published }
    OPTIONAL { ?summary dandi:species/schema:name ?speciesName }
    OPTIONAL { ?summary dandi:approach/schema:name ?approachName }
    OPTIONAL { ?summary dandi:dataStandard/schema:name ?standardName }
  }
}
GROUP BY ?dandiset ?identifier ?name ?version ?files ?subjects ?bytes ?created ?published
ORDER BY ?identifier
LIMIT ${LIMITS.DANDISETS}`;

// How many assets are loaded per dandiset (asset-level metadata is loaded for
// some dandisets only).
export const ASSET_COUNTS_QUERY = `${PREFIXES}
SELECT ?dandiset (COUNT(?asset) AS ?assets)
WHERE {
  GRAPH <{{graph}}> {
    ?asset a dandi:Asset ; schema:isPartOf ?v .
    ?dandiset pav:hasCurrentVersion ?v .
  }
}
GROUP BY ?dandiset
LIMIT ${LIMITS.DANDISETS}`;

// One dandiset's record: the current version's description and summary.
export const DANDISET_QUERY = `${PREFIXES}
SELECT ?v ?identifier ?name ?version ?description ?citation ?doi ?url ?created ?published
       ?studyTarget ?protocol ?files ?subjects ?bytes
       (GROUP_CONCAT(DISTINCT ?licenseValue; separator="; ") AS ?license)
       (GROUP_CONCAT(DISTINCT ?keyword; separator="; ") AS ?keywords)
       (GROUP_CONCAT(DISTINCT ?aboutName; separator="; ") AS ?about)
       (GROUP_CONCAT(DISTINCT ?speciesName; separator="; ") AS ?species)
       (GROUP_CONCAT(DISTINCT ?approachName; separator="; ") AS ?approach)
       (GROUP_CONCAT(DISTINCT ?techniqueName; separator="; ") AS ?techniques)
       (GROUP_CONCAT(DISTINCT ?standardName; separator="; ") AS ?standard)
       (GROUP_CONCAT(DISTINCT ?variable; separator="; ") AS ?variables)
WHERE {
  GRAPH <{{graph}}> {
    <{{dandiset}}> pav:hasCurrentVersion ?v ; schema:identifier ?identifier .
    ?v schema:name ?name ; schema:version ?version .
    OPTIONAL { ?v schema:description ?description }
    OPTIONAL { ?v schema:citation ?citation }
    OPTIONAL { ?v dandi:doi ?doi }
    OPTIONAL { ?v schema:url ?url }
    OPTIONAL { ?v schema:dateCreated ?created }
    OPTIONAL { ?v schema:datePublished ?published }
    OPTIONAL { ?v dandi:studyTarget ?studyTarget }
    OPTIONAL { ?v dandi:protocol ?protocol }
    OPTIONAL { ?v schema:license ?licenseValue }
    OPTIONAL { ?v schema:keywords ?keyword }
    OPTIONAL { ?v schema:about/schema:name ?aboutName }
    OPTIONAL {
      ?v dandi:assetsSummary ?summary .
      OPTIONAL { ?summary dandi:numberOfFiles ?files }
      OPTIONAL { ?summary dandi:numberOfSubjects ?subjects }
      OPTIONAL { ?summary dandi:numberOfBytes ?bytes }
      OPTIONAL { ?summary dandi:species/schema:name ?speciesName }
      OPTIONAL { ?summary dandi:approach/schema:name ?approachName }
      OPTIONAL { ?summary schema:measurementTechnique/schema:name ?techniqueName }
      OPTIONAL { ?summary dandi:dataStandard/schema:name ?standardName }
      OPTIONAL { ?summary schema:variableMeasured ?variable }
    }
  }
}
GROUP BY ?v ?identifier ?name ?version ?description ?citation ?doi ?url ?created ?published
         ?studyTarget ?protocol ?files ?subjects ?bytes
LIMIT 1`;

// The current version's contributors: people and organizations, with their
// identifier (an ORCID for people), roles and affiliations.
export const CONTRIBUTORS_QUERY = `${PREFIXES}
SELECT ?contributor ?type ?name ?identifier ?inCitation
       (GROUP_CONCAT(DISTINCT STRAFTER(STR(?role), "datacite/"); separator=", ") AS ?roles)
       (GROUP_CONCAT(DISTINCT ?affiliationName; separator="; ") AS ?affiliations)
WHERE {
  GRAPH <{{graph}}> {
    <{{dandiset}}> pav:hasCurrentVersion ?v .
    ?v schema:contributor ?contributor .
    ?contributor a ?type ; schema:name ?name .
    OPTIONAL { ?contributor schema:identifier ?identifier }
    OPTIONAL { ?contributor dandi:includeInCitation ?inCitation }
    OPTIONAL { ?contributor schema:roleName ?role }
    OPTIONAL { ?contributor schema:affiliation/schema:name ?affiliationName }
  }
}
GROUP BY ?contributor ?type ?name ?identifier ?inCitation
LIMIT 500`;

// The dandiset's subjects (loaded with its assets), with how many assets each has.
export const SUBJECTS_QUERY = `${PREFIXES}
SELECT ?subject ?identifier ?genotype (COUNT(DISTINCT ?asset) AS ?assets)
       (GROUP_CONCAT(DISTINCT ?speciesName; separator="; ") AS ?species)
       (GROUP_CONCAT(DISTINCT ?sexName; separator="; ") AS ?sex)
WHERE {
  GRAPH <{{graph}}> {
    ?subject a dandi:Participant ; schema:isPartOf <{{dandiset}}> ; schema:identifier ?identifier .
    OPTIONAL { ?subject dandi:genotype ?genotype }
    OPTIONAL { ?subject dandi:species/schema:name ?speciesName }
    OPTIONAL { ?subject dandi:sex/schema:name ?sexName }
    OPTIONAL { ?asset prov:wasAttributedTo ?subject }
  }
}
GROUP BY ?subject ?identifier ?genotype
ORDER BY ?identifier
LIMIT ${LIMITS.SUBJECTS}`;

// The current version's assets: path, size, format, the subject and the age at
// the recording, the session, and the download link (the API's, not the blob's).
export const ASSETS_QUERY = `${PREFIXES}
SELECT ?asset ?path ?size ?format ?age ?subjectId
       (SAMPLE(?sessionId) AS ?session) (SAMPLE(?sessionStart) AS ?sessionDate)
       (SAMPLE(?downloadUrl) AS ?download)
WHERE {
  GRAPH <{{graph}}> {
    <{{dandiset}}> pav:hasCurrentVersion ?v .
    ?asset a dandi:Asset ; schema:isPartOf ?v ; dandi:path ?path .
    OPTIONAL { ?asset schema:contentSize ?size }
    OPTIONAL { ?asset schema:encodingFormat ?format }
    OPTIONAL { ?asset dandi:age/schema:value ?age }
    OPTIONAL { ?asset prov:wasAttributedTo/schema:identifier ?subjectId }
    OPTIONAL { ?asset prov:wasGeneratedBy ?session . ?session a dandi:Session .
               OPTIONAL { ?session schema:identifier ?sessionId }
               OPTIONAL { ?session schema:startDate ?sessionStart } }
    OPTIONAL { ?asset schema:contentUrl ?downloadUrl . FILTER(CONTAINS(STR(?downloadUrl), "api.dandiarchive.org")) }
  }
}
GROUP BY ?asset ?path ?size ?format ?age ?subjectId
ORDER BY ?path
LIMIT ${LIMITS.ASSETS}`;

// How many of each dandiset's assets are Patch-seq recordings (linked).
export const PATCHSEQ_COUNTS_QUERY = `${PREFIXES}
SELECT ?dandiset (COUNT(DISTINCT ?asset) AS ?cells)
WHERE {
  GRAPH <{{graph}}> { ?recording schema:sameAs ?asset . FILTER(STRSTARTS(STR(?asset), "http://dandiarchive.org/asset/")) }
  GRAPH <{{graph}}> { ?asset schema:isPartOf ?v . ?dandiset pav:hasCurrentVersion ?v . }
}
GROUP BY ?dandiset
LIMIT ${LIMITS.DANDISETS}`;

// The dandiset's assets that are Patch-seq recordings: the patched cell, its
// brain region and the cluster of its cell type mapping.
export const PATCHSEQ_FILES_QUERY = `${PREFIXES}
SELECT ?asset ?cell ?cellLabel ?region (SAMPLE(?accession) AS ?cluster)
WHERE {
  GRAPH <{{graph}}> { ?recording schema:sameAs ?asset . }
  GRAPH <{{graph}}> { ?asset schema:isPartOf ?v . <{{dandiset}}> pav:hasCurrentVersion ?v . }
  GRAPH <{{graph}}> {
    ?recording prov:wasDerivedFrom ?cell .
    ?cell a bican:PatchedCell ; rdfs:label ?cellLabel .
    OPTIONAL { ?cell bican:patched_cell_structure ?region }
    OPTIONAL { ?mapping epi:about ?cell ; bican:cluster_accession_id ?accession }
  }
}
GROUP BY ?asset ?cell ?cellLabel ?region
LIMIT ${LIMITS.PATCHSEQ}`;

// The dandiset's subjects that are Patch-seq donors, with how many Patch-seq
// cells each donor has (in all dandisets).
export const PATCHSEQ_DONORS_QUERY = `${PREFIXES}
SELECT ?subject ?donor ?donorLabel (COUNT(DISTINCT ?cell) AS ?cells)
WHERE {
  GRAPH <{{graph}}> {
    ?donor schema:sameAs ?subject .
    FILTER(STRSTARTS(STR(?subject), CONCAT(STR(<{{dandiset}}>), "/subject/")))
  }
  GRAPH <{{graph}}> {
    ?donor rdfs:label ?donorLabel .
    OPTIONAL { ?cell prov:wasDerivedFrom ?donor ; a bican:PatchedCell . }
  }
}
GROUP BY ?subject ?donor ?donorLabel
LIMIT ${LIMITS.PATCHSEQ}`;
