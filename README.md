# dh-llm

Testing integration of LLMs into
[DataHarmonizer](https://github.com/cidgoh/DataHarmonizer) use cases.

![CI][badge]

[badge]: https://github.com/ivansg44/dh-llm/actions/workflows/ci.yml/badge.svg

## Installation

Use the package manager [npm](https://www.npmjs.com/) to install dh-llm.

`npm install`

## Usage

`dh-llm` is currently a work-in-progress. The main front-facing functionality
currently used in end-to-end testing is found in [src/index.js](src/index.js).

`parseDHSchemaYaml` parses DataHarmonizer schemas. Examples of DataHarmonizer
schemas are found in [test/fixtures/dh-schemas/](test/fixtures/dh-schemas).

`parseMappingTermsYaml` parses `MappingTerms` files, which are files containing
test terms to map against DataHarmonizer schemas. Examples of `MappingTerms`
files are found in [test/fixtures/mapping-terms/](test/fixtures/mapping-terms).

`MappingTermsResolver` is a class instantiated from:

- a parsed DataHarmonizer schema object
- a parsed `MappingTerms` object
- an OpenAI key

`MappingTermsResolver` will map terms from the `MappingTerms` object against the
DataHarmonizer schema object, using a variety of mapping techniques, and then
output a `MappingTermsResults` object. Examples of `MappingTermsResults` outputs
are found in [test/golden/mappingTermsResolver/](test/golden/mappingTermsResolver).

### Unit and integration tests

`npm test`

### End-to-end tests

[You need to set an OpenAI key](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety).

`npm run test:index`
