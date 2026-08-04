# Distinguish Projects from Workspaces

Usage is attributed to a logical Project separately from the local Workspace in which an Agent Client ran. Git identity groups a repository's main checkout and worktrees into one Project while retaining each directory as a Workspace for drill-down; a non-Git directory temporarily serves as both, preventing client-specific paths from fragmenting cross-client project totals.
