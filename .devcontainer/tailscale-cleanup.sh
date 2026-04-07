#!/bin/bash
# Supervisor eventlistener: runs tailscale logout when supervisord is shutting down.
# Protocol: write READY, read the event line, act, write RESULT.
printf "READY\n"
read -r line
sudo tailscale logout 2>/dev/null || true
printf "RESULT 2\nOK\n"
