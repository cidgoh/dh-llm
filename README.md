# dh-llm

dh-llm is a JavaScript library for mapping user-provided terms to controlled
vocabularies using embeddings and large language models (LLMs).

![CI][badge]

[badge]: https://github.com/ivansg44/dh-llm/actions/workflows/ci.yml/badge.svg

**Features**:

- Embedding-based semantic mapping
- Zero-shot LLM-based mapping
- Hybrid embedding-based retrieval and LLM-based reranking
- Configurable clients and models supporting OpenAI-compatible APIs:
  - Embeddings (`embeddings.create`)
  - Chat Completions (`chat.completions.create`)
- Support for combining independent API providers
- Integration with DataHarmonizer schemas

## Installation

`dh-llm` runs in a [Node.js](https://nodejs.org/) environment and requires:

- Node.js version 22 or later
- [npm](https://www.npmjs.com/).

### For users: Installing dh-llm in your project

If you want to use `dh-llm` in your own JavaScript project, install it as a
dependency directly from its GitHub repository:

```sh
npm install github:cidgoh/dh-llm
```

To install a specific branch, tag, or commit:

```sh
npm install github:cidgoh/dh-llm#<ref>
```

### For contributors: Setting up a development environment

If you want to contribute to the development of `dh-llm`, clone the repository
and install its dependencies:

```sh
git clone https://github.com/cidgoh/dh-llm.git
cd dh-llm
npm install
```

See the [Contributing](#contributing) section for development and testing
instructions.

## Usage

`dh-llm` is currently a work-in-progress. The main front-facing functionality
currently used in end-to-end testing is found in [src/index.js](src/index.js).

`parseDHSchemaYaml` parses DataHarmonizer schemas. Examples of DataHarmonizer
schemas are found in [test/fixtures/dh-schemas/](test/fixtures/dh-schemas).

`parseMappingEvaluationYaml` parses `MappingEvaluation` files, which are files containing
test terms to map against DataHarmonizer schemas. Examples of `MappingEvaluation`
files are found in [test/fixtures/mappingEvaluationResults/](test/fixtures/mapping-evaluation).

`MappingEvaluationResolver` is a class instantiated from:

- a parsed DataHarmonizer schema object
- a parsed `MappingEvaluation` object
- an OpenAI key

`MappingEvaluationResolver` will map terms from the `MappingEvaluation` object against the
DataHarmonizer schema object, using a variety of mapping techniques, and then
output a `MappingEvaluationResult` object. Examples of `MappingEvaluationResult` outputs
are found in [test/golden/mappingEvaluationResolver/](test/golden/mapping-evaluation).

## Limitations and Responsible Use

LLM-generated mappings may be:

- inaccurate
- misleading
- inappropriate

In particular, LLMs may suggest mappings that overlook important historical,
political, cultural, or scientific distinctions.

**Mapping suggestions should be reviewed by users before being accepted or applied.**

Applications integrating `dh-llm` should communicate this limitation to end users.

## Contributing

This repository is currently private. Contributions are limited to project
collaborators.

### Development

Run the following before submitting changes:

- `npm run lint` — Lint code
- `npm run format` — Format code
- `npm run test` — Unit & integration tests
- `npm run test:index` — End-to-end tests ([requires API key][api_key])

[api_key]: https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety

### GenAI use

This project uses GenAI for drafting implementations, documentation, and tests.
All architecture, specifications, and final code are designed, reviewed, and
approved by the project authors.

## Project status

This project is under active development, with the current focus on helping
users harmonize data manually entered into
[DataHarmonizer](https://github.com/cidgoh/DataHarmonizer).

Although the underlying mapping algorithms are designed to be
application-independent, the public API is currently oriented towards
DataHarmonizer use cases and mapping evaluation.

Functionality and public APIs may change as development progresses.
