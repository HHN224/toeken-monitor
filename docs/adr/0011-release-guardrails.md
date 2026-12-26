# Gate releases on version match, packaged smoke test, and checksums

The Windows build is distributed unsigned, so the release pipeline has to supply the trust anchors a
code-signing certificate would otherwise provide: an explicit statement of what was built, from which
commit, and that the packaged application actually launches. The release workflow therefore exists
separately from CI and runs only for `v*` tags or a manual dispatch.

The first workflow step derives the expected tag from `package.json` and fails the run when a tag
push does not match the checked-out version, and when the tag already points at a different commit.
Tag and package version can thus never drift apart silently, and a re-run always publishes assets for
the commit the tag names. Packaging runs with `--publish never` so electron-builder cannot publish
before verification, then a two-minute smoke test launches the packaged executable and checks its UI
before anything is uploaded.

Artifacts are hashed with SHA-256 into a `SHA256SUMS.txt` asset, and the release is published through
`gh`: an existing release receives the assets with `--clobber`, a new one is created with bilingual
(English and Chinese) notes that document the SmartScreen warning and the hash-verification procedure.
The consequence is a deliberate trade: no paid signing certificate, so Windows shows the unknown
publisher warning on first launch, and the README instructs users to compare `Get-FileHash` output
against `SHA256SUMS.txt` before trusting the download. Version bumps are now mandatory for each
release rather than optional, because the tag must match `package.json` exactly.
