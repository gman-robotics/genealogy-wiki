# Thistledown Fixture Tree (synthetic, wave W3 proof data)

Synthetic fixture people (Cornelius, Wilhelmina, and Rosalind Thistledown — `I9001`-`I9003`), reused verbatim from the wave W1/W2/W3 fixtures (`tree/fixtures/thistledown-markdown/`). Not real people; do not treat as genealogical data.

```mermaid
flowchart TD
    %% Nodes
    I9001["Cornelius Thistledown<br/>1801-1867 ?"]
    I9002["Wilhelmina Thistledown ?"]
    I9003["Rosalind Thistledown<br/>1825-1899 ?"]

    %% Parent -> child
    I9001 --> I9003
    I9002 --> I9003

    %% Spouses
    I9001 -.-> I9002

    %% Styling (agent/generate-mermaid-tree.md "Style Guidelines")
    classDef male fill:#d6eaf8,stroke:#2980b9
    classDef female fill:#f5eef8,stroke:#8e44ad
    classDef living fill:#e8f8f5,stroke:#1abc9c
    class I9001 male
    class I9002,I9003 female
```
