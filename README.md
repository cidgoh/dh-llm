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

`dh-llm` currently provides a public API for mapping user-provided values to
permissible values defined in DataHarmonizer schemas.

The following example demonstrates how to map input values against the
permissible values of a specific slot within a DataHarmonizer schema.

### Parsing a DataHarmonizer schema

`parseDHSchemaYaml` parses a DataHarmonizer YAML schema file into an object
that can be used by `DataHarmonizerSlotResolver`.

```js
import { parseDHSchemaYaml } from 'dh-llm';

const dhSchema = parseDHSchemaYaml(
  'test/fixtures/dh-schemas/canada-covid19.yaml'
);
```

Example DataHarmonizer schemas can be found in
[test/fixtures/dh-schemas/](test/fixtures/dh-schemas).

### Configuring an API client

`dh-llm` requires callers to provide their own API client and model
identifiers. The client must support one or both of the following
OpenAI-compatible API methods, depending on the mapping technique used:

- `client.chat.completions.create`
- `client.embeddings.create`

`dh-llm` does not require a specific client SDK or API provider.

For this example, we use the OpenAI JavaScript SDK. Install it separately
in your project:

```sh
npm install openai
```

Set your OpenAI API key as an environment variable:

```sh
export OPENAI_API_KEY="your-api-key"
```

Create the client and specify the models to use:

```js
import { OpenAI } from 'openai';

const client = new OpenAI({ timeout: 60000 });

const clientModels = {
  chat: 'gpt-6-luna',
  embedding: 'text-embedding-3-small',
};
```

See [Provider compatibility](docs/provider-compatibility.md) for examples using
alternative API providers.

### Creating a DataHarmonizer slot resolver

`DataHarmonizerSlotResolver` resolves user-provided values against the
permissible values associated with a specific slot in a DataHarmonizer
schema.

The resolver is initialized with:

- A parsed DataHarmonizer schema
- The name of the slot to map against
- A list of user-provided values
- An API client
- Model identifiers

```js
import { DataHarmonizerSlotResolver } from 'dh-llm';

const slotName = 'host_scientific_name';

const inputVals = [
  'Homo sapiens',
  'Bos',
  'Canis lupus',
  'Chiropteradae',
  'Cat catus',
  'G gallus',
  'tiger',
  'Sus scrofa',
];

const resolver = new DataHarmonizerSlotResolver(
  dhSchema,
  slotName,
  inputVals,
  client,
  clientModels
);
```

### Mapping input values

The resolver provides multiple mapping techniques.

| Method        | Mapping technique                                 | Required API     |
| ------------- | ------------------------------------------------- | ---------------- |
| `embedMap`    | Embedding-based semantic mapping                  | Embeddings       |
| `llmMap`      | Zero-shot LLM-based mapping                       | Chat Completions |
| `embedLlmMap` | Embedding-based retrieval and LLM-based reranking | Both             |

For example, to perform zero-shot LLM-based mapping:

```js
const result = await resolver.llmMap();

console.log(result);
```

Alternatively, to perform hybrid mapping:

```js
const result = await resolver.embedLlmMap();

console.log(result);
```

Each mapping technique returns a `MappingResult` object, where:

- Keys correspond to the original input terms.
- Values are arrays of candidate mappings drawn from the permissible values
  associated with the specified slot.
- Higher-ranked candidates appear earlier in each array.
- An empty array indicates that no mapping candidates were returned.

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
