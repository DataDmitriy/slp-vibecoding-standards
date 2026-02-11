# Git Workflow

## Branches

| Type | Pattern | Example |
|------|---------|---------|
| Feature | `feature/short-description` | `feature/add-user-auth` |
| Bug fix | `fix/short-description` | `fix/login-redirect` |
| Hotfix | `hotfix/short-description` | `hotfix/crash-on-submit` |
| Chore | `chore/short-description` | `chore/update-deps` |

**Flow:**
```
main ← develop ← feature/my-feature
```
- `main` = production (always deployable)
- `develop` = integration (merge features here)
- Feature branches = your work

---

## Commit Messages

Use [Conventional Commits](https://www.conventionalcommits.org/):

```
type(scope): short description
```

**Types:**
| Type | When |
|------|------|
| `feat` | New feature |
| `fix` | Bug fix |
| `docs` | Documentation only |
| `style` | Formatting, no logic change |
| `refactor` | Code restructuring |
| `test` | Adding/updating tests |
| `chore` | Deps, configs, tooling |

**Examples:**
```
feat(auth): add Google OAuth login
fix(api): handle null user in profile endpoint
docs(readme): add deployment instructions
chore(deps): bump vite to 6.1
```

---

## Pull Request Checklist

Before requesting review:

- [ ] Code compiles (`pnpm build`)
- [ ] Linting passes (`pnpm lint`)
- [ ] Tests pass (`pnpm test`)
- [ ] No `console.log` left behind
- [ ] No secrets or `.env` values committed
- [ ] Self-reviewed the diff
- [ ] ADR written (if architectural decision was made)

---

## Definition of Done

A task is **done** when:

1. ✅ Code written, reviewed, and merged
2. ✅ Tests pass
3. ✅ Deployed to staging and verified
4. ✅ No known regressions
5. ✅ ADR written for architectural decisions (see [ADR_GUIDE.md](../ADR_GUIDE.md))

---

## Tips

- **Commit often, push daily** — small commits are easier to review and revert
- **Keep PRs small** — under 400 lines changed if possible
- **Write descriptive PR titles** — they become your changelog

---

## Versioning & Releases

Use [Semantic Versioning](https://semver.org/) — `MAJOR.MINOR.PATCH`:

| Change | Bump | Example |
|--------|------|---------|
| Breaking API change | `MAJOR` | `1.0.0` → `2.0.0` |
| New feature (backwards-compatible) | `MINOR` | `1.0.0` → `1.1.0` |
| Bug fix | `PATCH` | `1.0.0` → `1.0.1` |

**Creating a release:**
```bash
# Tag the release
git tag -a v1.2.0 -m "feat: add user preferences"
git push origin v1.2.0
```

Use tags to trigger CI/CD release pipelines. Keep a `CHANGELOG.md` updated — or generate it from Conventional Commit messages.

---

## Branch Protection

Set these up on `main` in your GitHub repo settings:

- ✅ Require pull request reviews (at least 1)
- ✅ Require status checks to pass (build, lint, test)
- ✅ Require branches to be up to date before merging
- ❌ No direct pushes to `main` — ever
