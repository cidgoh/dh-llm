# dh-llm

`dh-llm` is a JavaScript library for mapping user-provided terms to controlled
vocabularies using embeddings and large language models (LLMs).

![CI][badge]

[badge]: https://github.com/ivansg44/dh-llm/actions/workflows/ci.yml/badge.svg

**Features**

- Embedding-based semantic mapping
- Zero-shot LLM-based mapping
- Hybrid mapping using embedding-based retrieval and LLM-based reranking
- Configurable clients and models supporting OpenAI-compatible APIs:
  - Embeddings (`embeddings.create`)
  - Chat Completions (`chat.completions.create`)
- Support for combining independent API providers
- Integration with DataHarmonizer schemas
- Support for Node.js and browser-based applications

## Installation

`dh-llm` can be used in [Node.js](https://nodejs.org/) and browser-based
applications.

Installing the package and running the development tools requires:

- [Node.js](https://nodejs.org/) version 22 or later
- [npm](https://www.npmjs.com/)

### For users: Installing dh-llm in your project

If you want to use `dh-llm` in your own JavaScript project, install it as a
dependency directly from its GitHub repository:

```sh
npm install github:cidgoh/dh-llm
```

To install a specific branch, tag, or commit, replace `REF` with the
desired branch name, tag, or commit hash:

```sh
npm install "github:cidgoh/dh-llm#REF"
```

For browser-based applications, use a browser-compatible bundler to include
`dh-llm` in your application. The Node.js version requirement applies to
Node.js usage and development tooling, not to the browser runtime.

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

The main JavaScript example is intended to run in Node.js, with the code
snippets used together in a single file (e.g., `example.mjs`). An alternative
browser-based schema loading example is also provided.

### Parsing a DataHarmonizer schema

`parseDHSchemaYaml` parses and validates DataHarmonizer YAML content into an
object that can be used by `DataHarmonizerSlotResolver`. It accepts a YAML
string, not a file path. The caller is responsible for loading the YAML content.

#### Node.js

For this example, download `canada-covid19.yaml` from the
[example DataHarmonizer schemas](test/fixtures/dh-schemas/) and save it
in your project directory.

<!-- readme-test -->

```js
import fs from 'node:fs';
import { parseDHSchemaYaml } from 'dh-llm';

const yamlContent = fs.readFileSync('./canada-covid19.yaml', 'utf8');
const dhSchema = parseDHSchemaYaml(yamlContent);
```

#### Browser

Alternatively, in a browser application, read YAML content from a user-selected
`File` object:

```js
import { parseDHSchemaYaml } from 'dh-llm';

async function parseSchemaFile(file) {
  return parseDHSchemaYaml(await file.text());
}
```

If the application already has a parsed DataHarmonizer schema, it can pass
that object directly to `DataHarmonizerSlotResolver` without using the parser.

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

<!-- readme-test -->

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

<!-- readme-test -->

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

<!-- readme-test -->

```js
const llmResult = await resolver.llmMap();

console.log(llmResult);
```

Alternatively, to perform hybrid mapping:

<!-- readme-test -->

```js
const embedLlmResult = await resolver.embedLlmMap();

console.log(embedLlmResult);
```

Each mapping technique returns a `MappingResult` object, where:

- Keys correspond to the original input terms.
- Values are arrays of candidate mappings drawn from the permissible values
  associated with the specified slot.
- Higher-ranked candidates appear earlier in each array.
- An empty array indicates that no mapping candidates were returned.

Reference mapping results for these input values can be found in
[test/golden/dataharmonizer-slot/canada-covid19/host-(scientific-name)][output].

[output]: test/golden/dataharmonizer-slot/canada-covid19/host-(scientific-name)

## Limitations and Responsible Use

Mapping suggestions generated by `dh-llm` may be:

- inaccurate
- misleading
- inappropriate

In particular, mapping suggestions may overlook important historical,
political, cultural, or scientific distinctions.

Mapping results may vary depending on the mapping technique, API provider,
and models used. Results may also vary between repeated executions.

**Mapping suggestions should be reviewed by users before being accepted
or applied.**

Applications integrating `dh-llm` should communicate these limitations to
end users.

### Data privacy and security

Mapping requests may transmit user-provided terms, field descriptions,
and controlled vocabulary terms to the configured API providers.

Users and applications integrating `dh-llm` are responsible for ensuring
that the selected API providers and deployment environments are appropriate
for the data being processed.

API credentials should not be hardcoded, committed to version control,
or exposed in client-side application code.

Browser compatibility does not imply that every API client or provider can
be used directly from a browser. Browser-based integrations must account for
client compatibility, cross-origin request restrictions, and credential
security. A backend service can be used to keep private API credentials
out of the browser.

### Provider compatibility

API providers and models may differ in their compatibility, performance,
and mapping quality.

Successful compatibility testing does not guarantee mapping accuracy or
suitability for a particular use case.

See [Provider compatibility](docs/provider-compatibility.md) for further
information on tested providers and technical limitations.

## Contributing

See [Installation](#installation) for instructions on setting up a
development environment.

### Development

The following commands are available for development and testing.

#### Standard development checks

Run the following before submitting changes:

- `npm run lint` — Lint code
- `npm run format` — Format code
- `npm run test` — Run unit and integration tests

#### Tests requiring API access

The following test suites make requests to external API providers and
require appropriate credentials:

- `npm run test:index` — Run end-to-end snapshot tests
- `npm run test:provider-compatibility` — Run provider compatibility tests

Running these test suites may incur API usage charges.

#### Configuring end-to-end snapshot tests

The end-to-end snapshot tests currently use OpenAI. Set the following
environment variable before running the tests:

```sh
export OPENAI_API_KEY="your-api-key"
```

Run the tests from the root of the repository:

```sh
npm run test:index
```

See OpenAI's [API key safety guidelines][api_key] for recommendations
on securely managing API keys.

[api_key]: https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety

##### _Regenerating golden files_

The snapshot tests compare mapping results against previously generated
golden files stored in `test/golden/`.

To regenerate these files, set the `GENERATE_GOLDEN` environment variable:

```bash
GENERATE_GOLDEN=true npm run test:index
```

Golden files may need to be regenerated when intentional changes are made
to mapping algorithms, LLM prompts, models, or test fixtures.

Changes to golden files should be reviewed before being committed.
Differences in mapping results do not necessarily indicate a regression,
as LLM-generated results may vary between executions.

Golden files should not be regenerated solely to resolve failing
snapshot tests without first investigating the differences.

#### Configuring provider compatibility tests

The provider compatibility tests verify compatibility with alternative
API providers and combinations of independent API providers.

Tests for providers without the required environment variables are
skipped.

See [Running provider compatibility tests](docs/provider-compatibility.md#running-provider-compatibility-tests)
for instructions on configuring the required environment variables and
running the tests.

#### GitHub Actions workflows

The following workflows are available through GitHub Actions:

| Workflow               | Purpose                                                                                   | Trigger   |
| ---------------------- | ----------------------------------------------------------------------------------------- | --------- |
| CI                     | Code quality, unit and integration tests, Node.js compatibility, and package installation | Automatic |
| Snapshot tests         | Mapping evaluation and regression testing                                                 | Manual    |
| README examples        | Verification of documented usage examples                                                 | Manual    |
| Provider compatibility | Verification of compatibility with alternative API providers                              | Manual    |

The CI workflow includes a browser build smoke test that bundles the installed
package for a browser target. This checks bundle compatibility, not execution
in a browser or browser-based API requests.

The README examples workflow extracts JavaScript code blocks marked with
`<!-- readme-test -->` from the Usage section and runs them together in
Node.js. Standalone examples, including browser examples, are left unmarked.

#### When to run API-dependent tests

API-dependent workflows do not need to be run for every pull request.
The appropriate workflows should be selected based on the nature of
the changes.

| Changes                                                     | Recommended workflows                                   |
| ----------------------------------------------------------- | ------------------------------------------------------- |
| Mapping algorithms or LLM prompts                           | Snapshot tests                                          |
| Mapping result processing                                   | Snapshot tests                                          |
| Public API or resolver interfaces                           | Snapshot tests, README examples                         |
| README usage examples                                       | README examples                                         |
| API client interfaces or model configuration                | Snapshot tests, README examples, provider compatibility |
| API request handling, response parsing, or retry mechanisms | Snapshot tests, provider compatibility                  |
| Dependencies affecting API interactions                     | Snapshot tests, README examples, provider compatibility |
| Preparation for a release                                   | All workflows                                           |
| Minor documentation or formatting changes                   | No additional workflows                                 |

These guidelines are not exhaustive. Contributors and maintainers should
consider the potential impact of their changes when determining which
additional tests to run.

API-dependent workflows may require maintainer approval to access
API credentials and may incur API usage charges.

### Evaluating mapping techniques

`dh-llm` provides functionality for evaluating and comparing mapping
techniques against DataHarmonizer schemas.

`MappingEvaluation` YAML files define collections of input terms to
map against specific slots within a DataHarmonizer schema.

Example files can be found in:

- [DataHarmonizer schemas](test/fixtures/dh-schemas/)
- [Mapping evaluation files](test/fixtures/mapping-evaluation/)

`parseDHSchemaYaml` parses DataHarmonizer schema YAML content, while
`parseMappingEvaluationYaml` parses mapping evaluation YAML content. Both
functions accept YAML strings rather than file paths.

For example, in Node.js:

```js
import fs from 'node:fs';
import { parseMappingEvaluationYaml } from 'dh-llm';

const mappingEvaluation = parseMappingEvaluationYaml(
  fs.readFileSync('./mapping-evaluation.yaml', 'utf8')
);
```

`MappingEvaluationResolver` is initialized with:

- A parsed DataHarmonizer schema
- A parsed `MappingEvaluation` object
- An API client
- Model identifiers

The resolver applies mapping techniques to the input terms defined
in the `MappingEvaluation` object and returns a
`MappingEvaluationResult` object.

This functionality is used in end-to-end testing to evaluate mapping
techniques and compare mapping results across executions.

Reference mapping results can be found in
[test/golden/mapping-evaluation/](test/golden/mapping-evaluation/).

Mapping results generated by LLMs may vary between executions.
Changes in mapping results do not necessarily indicate a regression
in mapping quality and should be reviewed in the context of the
mapping technique and input terms.

### GenAI use

This project uses GenAI for drafting implementations, documentation, and tests.
All architecture, specifications, and final code are designed, reviewed, and
approved by the project authors.

## License

This project is licensed under the [MIT License](LICENSE).

## Project status

This project is under active development, with the current focus on helping
users harmonize data manually entered into
[DataHarmonizer](https://github.com/cidgoh/DataHarmonizer).

Although the underlying mapping algorithms are designed to be
application-independent, the public API is currently oriented towards
DataHarmonizer use cases and mapping evaluation.

Functionality and public APIs may change as development progresses.
