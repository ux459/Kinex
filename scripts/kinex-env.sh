# Sourced before gh/git work in this container.
# Only /workspace survives environment resets, so credentials live there.
export GH_CONFIG_DIR=/workspace/.kinex/gh
export GIT_CONFIG_GLOBAL=/workspace/.kinex/gitconfig
export KINEX_DATABASE_URL="${KINEX_DATABASE_URL:-mysql://kinex:kinex_dev_pw@127.0.0.1:3306/kinex}"
