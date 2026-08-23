# Genealogy Wiki — Family Tree

Rendered from this repository's own `individuals/` Markdown tree. Currently a single placeholder individual (`I0001`, no recorded relationships) — the diagram will grow automatically as real, sourced people are added.

```mermaid
flowchart TD
    %% Nodes
    I0001["Example Person<br/>1850-1920 ?"]

    %% Styling (agent/generate-mermaid-tree.md "Style Guidelines")
    classDef male fill:#d6eaf8,stroke:#2980b9
    classDef female fill:#f5eef8,stroke:#8e44ad
    classDef living fill:#e8f8f5,stroke:#1abc9c
    class I0001 male
```
