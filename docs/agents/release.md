# Releasing

A release is a version-bump PR, then a tag and a GitHub release on the merge commit. Follow the Home Repo's branching and reviewer rules for the PR.

1. Branch `chore/release-X-Y-Z` from an up-to-date `master` and run `npm version X.Y.Z --no-git-tag-version`. Only `package.json` and `package-lock.json` change.
2. Choose the bump from what landed since the last tag (`git log <last tag>..master`): a break to a Helper's interface (a removed or renamed flag, say) is major, a new feature is minor, a fix is patch.
3. Commit as `chore: release X.Y.Z`. The body says why that bump. When the release includes changes that `npm run check:python-parity` covers (see `AGENTS.md`), run it and put its results in the body, as the 8.0.0 commit does.
4. Open the PR with the org template and merge it with a squash once CI passes.
5. On the squash commit on `master`: `git tag -a vX.Y.Z -m "chore: release X.Y.Z" <sha>`, `git push origin vX.Y.Z`, then `gh release create vX.Y.Z --verify-tag --generate-notes --title vX.Y.Z`.
