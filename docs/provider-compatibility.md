# Provider compatibility

`dh-llm` is designed to be independent of any specific API provider or
client SDK. Callers are responsible for configuring API clients and
specifying the models to use.

This document describes the required client interfaces, tested API
providers, and examples of alternative client configurations.

## Client and model requirements

`dh-llm` uses the following OpenAI-compatible API interfaces:

- Chat Completions (`client.chat.completions.create`)
- Embeddings (`client.embeddings.create`)

The required interfaces depend on the mapping technique being used:

| Mapping technique | Chat Completions | Embeddings   |
| ----------------- | ---------------- | ------------ |
| `llmMap`          | Required         | Not required |
| `embedMap`        | Not required     | Required     |
| `embedLlmMap`     | Required         | Required     |

A client may implement either or both interfaces. The implemented methods must
accept compatible request parameters and return compatible response structures.
The interfaces may also be provided by independent API providers.

Model identifiers are specified separately from the client:

```js
const clientModels = {
  chat: 'chat-model-name',
  embedding: 'embedding-model-name',
};
```

Only the model identifiers required by the selected mapping technique
need to be provided.

Model availability and valid model identifiers depend on the API
provider.

## Tested providers

The following providers and models have been tested with `dh-llm`.

| Provider               | Model                    | API interface    |
| ---------------------- | ------------------------ | ---------------- |
| OpenAI                 | `gpt-6-luna`             | Chat Completions |
| OpenAI                 | `text-embedding-3-small` | Embeddings       |
| Anthropic              | `claude-haiku-5-5`       | Chat Completions |
| Voyage                 | `voyage-4`               | Embeddings       |
| Climate Smart Agrifood | `Qwen2.5-Omni-7B-Q4_K_M` | Chat Completions |
| CIDGOH AI              | `Qwen_Qwen3.5-9B-Q4_K_M` | Chat Completions |

The following combinations of independent API providers have also
been tested:

| Mapping technique | Chat provider | Embedding provider |
| ----------------- | ------------- | ------------------ |
| `embedLlmMap`     | Anthropic     | Voyage             |

OpenAI compatibility is tested through the end-to-end test suite.
Alternative provider compatibility is tested through the dedicated
provider compatibility test suite.

The list of tested providers and models is not exhaustive. Other providers and
models may be compatible if they implement the required API interfaces.

Successful compatibility testing does not guarantee mapping accuracy,
reproducibility, performance, or compatibility with all models offered
by a provider.

## Client configuration examples

The following examples are intended for Node.js environments and use the
OpenAI JavaScript SDK to communicate with OpenAI-compatible API endpoints.

For browser-based integrations, client implementations must be compatible
with the browser environment. API providers must permit cross-origin requests
if accessed directly from the browser. Private API credentials should remain
on a backend service rather than being exposed to browser applications.

The SDK is not a runtime dependency of `dh-llm`. To follow these
examples, install it separately:

```sh
npm install openai
```

Other client implementations may also be used, provided they implement
the required API interfaces.

Each example below produces a `client` and `clientModels` object that
can be used with the resolver described in the
[Usage section of the README](../README.md#usage).

### OpenAI

OpenAI provides both Chat Completions and Embeddings APIs.

Set the API key as an environment variable:

```sh
export OPENAI_API_KEY="your-api-key"
```

Configure the client and models:

```js
import { OpenAI } from 'openai';

const client = new OpenAI({
  timeout: 60000,
});

const clientModels = {
  chat: 'gpt-6-luna',
  embedding: 'text-embedding-3-small',
};
```

This configuration can be used with `llmMap`, `embedMap`, and
`embedLlmMap`.

### Anthropic

Anthropic provides an OpenAI-compatible Chat Completions API.

Set the API key as an environment variable:

```sh
export ANTHROPIC_API_KEY="your-api-key"
```

Configure the client and model:

```js
import { OpenAI } from 'openai';

const client = new OpenAI({
  baseURL: 'https://api.anthropic.com/v1',
  apiKey: process.env.ANTHROPIC_API_KEY,
  timeout: 60000,
});

const clientModels = {
  chat: 'claude-haiku-5-5',
};
```

This configuration can be used with `llmMap`.

To use `embedLlmMap`, an additional client providing an Embeddings
API interface is required.

### Voyage

Voyage provides an OpenAI-compatible Embeddings API.

Set the API key as an environment variable:

```sh
export VOYAGE_API_KEY="your-api-key"
```

Configure the client and model:

```js
import { OpenAI } from 'openai';

const client = new OpenAI({
  baseURL: 'https://ai.mongodb.com/v1',
  apiKey: process.env.VOYAGE_API_KEY,
  timeout: 60000,
});

const clientModels = {
  embedding: 'voyage-4',
};
```

This configuration can be used with `embedMap`.

To use `embedLlmMap`, an additional client providing a Chat
Completions API interface is required.

### Climate Smart Agrifood

The Climate Smart Agrifood LLM server provides an OpenAI-compatible
Chat Completions API for accessing hosted LLMs.

Access to the server and an API key are required.

Set the API key as an environment variable:

```sh
export CLIMATE_API_KEY="your-api-key"
```

Configure the client and model:

```js
import { OpenAI } from 'openai';

const client = new OpenAI({
  baseURL: 'https://ai.climatesmartagrifood.ca/api',
  apiKey: process.env.CLIMATE_API_KEY,
  timeout: 60000,
});

const clientModels = {
  chat: 'Qwen2.5-Omni-7B-Q4_K_M',
};
```

This configuration can be used with `llmMap`.

Model availability may vary depending on the server configuration.

### CIDGOH AI

The CIDGOH AI server provides an OpenAI-compatible Chat Completions API
for accessing hosted LLMs.

Access to the server and an API key are required.

Set the API key as an environment variable:

```sh
export CIDGOH_API_KEY="your-api-key"
```

Configure the client and model:

```js
import { OpenAI } from 'openai';

const client = new OpenAI({
  baseURL: 'https://ai.cidgoh.ca/api',
  apiKey: process.env.CIDGOH_API_KEY,
  timeout: 60000,
});

const clientModels = {
  chat: 'Qwen_Qwen3.5-9B-Q4_K_M',
};
```

This configuration can be used with `llmMap`.

Model availability may vary depending on the server configuration.

A similar configuration can be used for other locally or remotely
hosted LLM servers that provide a compatible Chat Completions API.

### Combining independent API providers

The Chat Completions and Embeddings API interfaces do not need to be
provided by the same API provider.

For example, Anthropic can be used for Chat Completions and Voyage
can be used for Embeddings.

Set the API keys as environment variables:

```sh
export ANTHROPIC_API_KEY="your-anthropic-api-key"
export VOYAGE_API_KEY="your-voyage-api-key"
```

Create independent clients for each provider:

```js
import { OpenAI } from 'openai';

const chatClient = new OpenAI({
  baseURL: 'https://api.anthropic.com/v1',
  apiKey: process.env.ANTHROPIC_API_KEY,
  timeout: 60000,
});

const embeddingClient = new OpenAI({
  baseURL: 'https://ai.mongodb.com/v1',
  apiKey: process.env.VOYAGE_API_KEY,
  timeout: 60000,
});
```

Combine the required API interfaces into a single client object:

```js
const client = {
  chat: chatClient.chat,
  embeddings: embeddingClient.embeddings,
};

const clientModels = {
  chat: 'claude-haiku-5-5',
  embedding: 'voyage-4',
};
```

This configuration can be used with `llmMap`, `embedMap`, and
`embedLlmMap`.

## Known limitations

### API compatibility

Providers offering OpenAI-compatible APIs may differ in their
implementation of API features, request parameters, and response
formats.

Compatibility with one model or endpoint does not necessarily imply
compatibility with all models or endpoints offered by the same
provider.

### LLM-generated output

LLMs may occasionally return malformed JSON or output that does not
conform to the expected structure.

`dh-llm` validates LLM-generated output and implements retry mechanisms
to handle request failures and invalid responses. However, requests
may still fail after the configured number of attempts.

### Embedding models

`dh-llm` does not require a specific embedding dimensionality.

Embeddings being compared must be generated using the same embedding
model and have the same dimensionality.

Different embedding models may produce different mapping candidates
and rankings.

### Performance

Request latency, rate limits, concurrency limits, and model
availability may vary between providers.

Locally hosted LLMs may require different timeout, batching, and
concurrency settings depending on the available hardware and server
configuration.

### Mapping quality

Compatibility with `dh-llm` does not guarantee mapping accuracy or
suitability for a particular mapping task.

See [Limitations and Responsible Use](../README.md#limitations-and-responsible-use)
for guidance on reviewing mapping suggestions.

### Data privacy and API key security

When selecting or combining API providers, consider the data handling
policies of each provider.

See [Limitations and Responsible Use](../README.md#limitations-and-responsible-use)
for guidance on data privacy and API key security.

## Running provider compatibility tests

The provider compatibility test suite is intended for contributors
who wish to verify compatibility with alternative API providers.

The tests are defined in
[test/providerCompatibility.test.js](../test/providerCompatibility.test.js).

Unlike the standard test suite, these tests make requests to external
API providers and require valid credentials and access to the
configured models.

### Configuring providers

Set the environment variables corresponding to the providers you
wish to test.

#### Anthropic

```sh
export ANTHROPIC_API_KEY="your-api-key"
export ANTHROPIC_CHAT_MODEL="claude-haiku-5-5"
```

#### Voyage

```sh
export VOYAGE_API_KEY="your-api-key"
export VOYAGE_EMBEDDING_MODEL="voyage-4"
```

#### Climate Smart Agrifood

```sh
export CLIMATE_API_KEY="your-api-key"
export CLIMATE_CHAT_MODEL="Qwen2.5-Omni-7B-Q4_K_M"
```

#### CIDGOH AI

```sh
export CIDGOH_API_KEY="your-api-key"
export CIDGOH_CHAT_MODEL="Qwen_Qwen3.5-9B-Q4_K_M"
```

### Running the tests

From the root of the repository, run:

```sh
npm run test:provider-compatibility
```

Tests for providers without the required environment variables are
skipped. If none of the providers are configured, all provider compatibility
tests are skipped. When reviewing test results, verify which tests were
executed, as a successful workflow run does not necessarily indicate that all
providers were tested.

Testing the hybrid Anthropic and Voyage configuration requires
environment variables for both providers.

The tests report mapping results and execution times and verify that:

- Mapping requests complete successfully.
- The returned mapping results contain the expected input terms.
- Each input term maps to an array of candidate terms.
- All returned candidates belong to the supplied target vocabulary.

These tests are intended to verify API compatibility and mapping
result structure, rather than semantic mapping accuracy.

Running these tests may incur API usage charges.
