# Releasing

1. Make a branch, change the code, open a pull request.
2. Set the version: `npm version minor --no-git-tag-version` (`patch` for a fix, `major` if old backups stop working).
3. Add `## <version>` with the changes to `CHANGELOG.md`.
4. Merge when CI and Security are green.

The Release workflow sees the new version, tests it again, updates the live app, then creates the tag and a GitHub release with a zip, its checksum and a signed build record. Merges without a new version change nothing for users.

**Go back to an older version:** revert the change, set a higher version number, and merge. User data stays on the phone, so never release code that cannot read data saved by the version before.

**Check a download:** `gh attestation verify topic-planner-v1.0.0.zip --repo <owner>/<repository>`
