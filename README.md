# GitHub Repos for LaunchBar

Browse and search the GitHub repositories you can access through your account and organizations.

## Setup

1. Install [GitHub CLI](https://cli.github.com/) and run `gh auth login --hostname github.com` if you need to sign in.
2. Open `GitHub Repos.lbaction` in Finder to install it in LaunchBar.
3. Select **GitHub Repos** in LaunchBar and press **Return** to load your repositories.

## Usage

- Press **Space** on the action to search by repository name, owner, or description.
- Press **Return** on a repository to open it on GitHub.
- In the browse list, press **Right Arrow** to find Issues, Pull Requests, and SSH or HTTPS clone URLs.
- Select **Refresh repositories** or type `refresh` to update the local list.

The action uses your existing GitHub CLI login. Search reads the local cache, and a failed refresh preserves the previous list.
