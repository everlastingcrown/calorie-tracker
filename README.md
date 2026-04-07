# agent-orchestrator-template
A template that installs the Agent Orchestrator with Claude Code, accessible using Tailscale.

# First time setup
After creating a new repo from this template, some additional setup steps are needed.

## Create Github Codespaces secrets
The following secrets need to be set and/or granted access to the repo for Github Codespaces:

`SLACK_WEBHOOK_URL`: A Slack webhook for messaging Slack.
`TS_AUTH_KEY`: A auth key to connect from Tailscale.

## `scripts/setup.sh`
If needed, put in initial setup steps here.

This will be run when:
- Creating a codespace instance for the first time, and
- When the agent orchestrator creates a new agent

## Setting up a Slack channel

Set up a new slack channel, recommended to be named after the repo.

Add the Github bot to the slack repo.

This channel will be a place to recieve notifications of changes to the repo,
and to be able to ask the Github bot to create issues.

## Updating `agent-orchestrator.yaml`

Replace any references to "agent-orchestrator-template" with the repo name/reference.

The slack channel will stay as `#orchestrator`, as it's a central channel linked to the shared webhook.

## Starting the Codespace for the first time

After the Github Codespace is built and started, run `claude --dangerously-skip-permissions`. Approve bypassing permissions, and log in for the first time.

You'll notice `agent-orchestrator` has created some files/made changes to `settings.json`. Commit and push these changes.

Stop/start the Github Codespaces instance after so that `agent-orchestrator` has set up Claude Code instances.

# Accessing `agent-orchestrator`

To access `agent-orchestrator` from any device connected to the Tailscale VPN:

1. Go to the Tailscale admin console
2. Identify the associated codespaces instance
3. Copy the DNS and navigate to `<dns>:3000` in the browser

Agent orchestrator should load and be accessible.