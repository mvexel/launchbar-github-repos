ObjC.import('Foundation');

const CACHE_MAX_AGE = 60 * 60 * 1000;
const REFRESH_ERRORS = {
    missingCLI: ['GitHub CLI not found', 'Install gh, then press Return to retry.'],
    signIn: ['Sign in to GitHub CLI', 'Run gh auth login --hostname github.com in Terminal, then retry.'],
    rateLimit: ['GitHub API rate limit reached', 'Try refreshing again later.'],
    accessDenied: ['GitHub denied access', 'Check repository access or organization SSO, then retry.'],
    cacheError: ['Couldn’t save the repository list', 'Press Return to try again.'],
    fetchError: ['Couldn’t refresh repositories', 'Press Return to try again.']
};

function run(args) {
    if (args.length === 2 && args[0] === 'normalize') return normalizePages(args[1]);

    const [cachePath, legacyPath, argument, status] = args;
    const query = argument.trim();
    if (status === 'refreshCommand') return JSON.stringify([refreshItem('Refresh repositories', '')]);

    const cache = readCache(cachePath, legacyPath);
    const error = REFRESH_ERRORS[status];
    let items;
    if (error) {
        const subtitle = cache ? 'Showing saved results. ' + error[1] : error[1];
        items = [refreshItem(error[0], query, subtitle, 'NSCaution')];
        if (cache) items = items.concat(resultItems(cache, query, false));
    } else {
        items = cache ? resultItems(cache, query) : [refreshItem('Load repositories', query)];
    }
    return JSON.stringify(items);
}

function normalizePages(path) {
    const pages = readJSON(path);
    if (!Array.isArray(pages) || !pages.every(Array.isArray)) {
        throw new Error('Unexpected GitHub repository response');
    }
    const repos = [];
    for (const page of pages) {
        for (const entry of page) {
            const repo = {
                name: entry.full_name,
                url: entry.html_url,
                description: entry.description || '',
                ssh: entry.ssh_url,
                https: entry.clone_url,
                isPrivate: entry.private,
                visibility: entry.visibility,
                archived: entry.archived,
                hasIssues: entry.has_issues
            };
            if (!isRepo(repo)) throw new Error('Unexpected GitHub repository');
            repos.push(repo);
        }
    }
    return JSON.stringify({ fetchedAt: Date.now(), repos: repos });
}

function readJSON(path) {
    const text = $.NSString.stringWithContentsOfFileEncodingError(path, $.NSUTF8StringEncoding, null);
    return JSON.parse(ObjC.unwrap(text));
}

function readCache(cachePath, legacyPath) {
    let cache;
    try {
        cache = readJSON(cachePath);
    } catch (error) {
        // A missing or unreadable snapshot can be recreated by refreshing.
    }
    if (!cache || !Array.isArray(cache.repos)) {
        cache = ObjC.deepUnwrap($.NSDictionary.dictionaryWithContentsOfFile(legacyPath));
    }
    if (!cache || !Array.isArray(cache.repos) || !cache.repos.every(isRepo)) return null;

    const seen = new Set();
    return {
        fetchedAt: cache.fetchedAt || 0,
        repos: cache.repos.filter(repo => {
            if (seen.has(repo.name)) return false;
            seen.add(repo.name);
            return true;
        })
    };
}

function isRepo(repo) {
    return repo && typeof repo.name === 'string' &&
        /^[\w-]+\/[\w.-]+$/.test(repo.name) &&
        repo.url === 'https://github.com/' + repo.name;
}

function resultItems(cache, query, showRefresh = true) {
    const matches = matchingRepos(cache.repos, query);
    const items = matches.map(repoItem);
    if (!items.length) {
        items.push({
            title: query ? 'No matching repositories' : 'No repositories found',
            subtitle: query ? 'Try a repository name, owner/repo, or a word from the description.' :
                'Refresh after changing repository access on GitHub.',
            alwaysShowsSubtitle: true
        });
    }
    if (showRefresh && (!matches.length || !query ||
        'refresh repositories'.startsWith(query.toLowerCase()))) {
        const stale = Date.now() - cache.fetchedAt > CACHE_MAX_AGE;
        items.push(refreshItem('Refresh repositories', query,
            stale ? 'The saved list is over an hour old. Press Return to update it.' :
                'Fetch the latest list from GitHub.', 'NSRefreshTemplate'));
    }
    return items;
}

function matchingRepos(repos, query) {
    const search = query.toLowerCase();
    if (!search) return repos;

    const words = search.split(/\s+/);
    const matches = [];
    for (const repo of repos) {
        const fullName = repo.name.toLowerCase();
        const name = fullName.split('/')[1];
        const description = (repo.description || '').toLowerCase();
        let rank;
        if (search === fullName || search === name) rank = 0;
        else if (name.startsWith(search) || fullName.startsWith(search)) rank = 1;
        else if (words.every(word => fullName.includes(word))) rank = 2;
        else if (words.every(word => fullName.includes(word) || description.includes(word))) rank = 3;
        else continue;
        matches.push({ repo: repo, rank: rank });
    }
    // Equal scores retain GitHub's most-recently-pushed order.
    return matches.sort((a, b) => a.rank - b.rank).map(match => match.repo);
}

function repoItem(repo) {
    const https = repo.https || repo.url + '.git';
    const children = [];
    if (repo.hasIssues !== false) children.push({ title: 'Issues', url: repo.url + '/issues' });
    children.push({ title: 'Pull Requests', url: repo.url + '/pulls' });
    if (repo.ssh) children.push(copyItem('Copy SSH Clone URL', repo.ssh));
    children.push(copyItem('Copy HTTPS Clone URL', https));

    const item = { title: repo.name, url: repo.url, children: children };
    if (repo.description) item.subtitle = repo.description.replace(/\s+/g, ' ').trim();
    if (repo.archived) item.label = 'Archived';
    if (repo.visibility === 'internal') item.badge = 'Internal';
    else if (repo.isPrivate) item.badge = 'Private';
    return item;
}

function refreshItem(title, query, subtitle, icon) {
    return {
        title: title,
        subtitle: subtitle || 'Fetch the list from GitHub.',
        alwaysShowsSubtitle: true,
        icon: icon || 'NSRefreshTemplate',
        action: 'refresh.sh',
        actionArgument: query,
        actionReturnsItems: true
    };
}

function copyItem(title, cloneURL) {
    return { title: title, action: 'copy.sh', actionArgument: cloneURL };
}

