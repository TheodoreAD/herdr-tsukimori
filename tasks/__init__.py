"""Every task this repository has: repo-tasks' shared ones, and the Herdr ones under `inv herdr.*`.

A package, not a `tasks.py`: the Herdr modules live in this folder, and a `tasks.py` beside it would
shadow the package, so invoke would load the file and none of them could be imported.
"""

from invoke import Collection
from repo_tasks import ns

from . import herdr, showcase

ns.add_collection(Collection.from_module(herdr), name="herdr")
ns.add_collection(Collection.from_module(showcase), name="showcase")
