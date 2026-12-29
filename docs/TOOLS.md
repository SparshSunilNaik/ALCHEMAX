# The tools and what they promise

Written by `npm run contracts` from the program itself. Contract version 1, 90 tools for AI clients.

Every call goes through the same checks: the tool has to be in this list, its input has to fit exactly, unknown fields are refused, every text and list has a longest size, no input is ever run as a command, and a file name only counts inside the folder of its project. An answer that is too long is cut and says so. When a call is stopped, the programs that it has started are stopped too. Only a build that a client has started goes on when the client stops waiting, up to its own limit.

In a task there are more rules: only one project, only what the owner has allowed, every call is counted, and a proposal needs the design to have been read as it is now. No tool can accept a proposal, tick a check, confirm a reading, write to a board or open a port.

## Read

Looks at stored data.

| Tool | Takes | Reaches | In a task | Afterwards | Leaves as evidence | Longest |
| --- | --- | --- | --- | --- | --- | --- |
| `project_list`<br>List projects | nothing | The list of projects. In a task only its own | Yes | Nothing. | None | 10 s |
| `project_inspect`<br>Read a project | `project` string | One project | Yes | Nothing. | None | 10 s |
| `component_search`<br>Search parts | `query`? string, `family`? string | The library of parts | Yes | Nothing. | None | 10 s |
| `component_inspect`<br>Read a part | `id` string | The library of parts | Yes | Nothing. | None | 10 s |
| `component_compare`<br>Compare parts | `ids` array | The library of parts | Yes | Nothing. | None | 10 s |
| `pin_conflicts_check`<br>Check pins | `project` string | One project | Yes | Nothing. | None | 10 s |
| `wiring_graph_inspect`<br>Read the wiring | `project` string | One project | Yes | Nothing. | None | 10 s |
| `validation_report`<br>Read the evidence | `project` string, `kind`? string | One project | Yes | Nothing. | None | 10 s |
| `evidence_inspect`<br>Open one piece of evidence | `id` string | One project | Yes | Nothing. | None | 10 s |
| `firmware_files`<br>List firmware files | `project` string, `path`? string | One project | Yes | Nothing. | None | 10 s |
| `firmware_build_results`<br>Read firmware status | `project` string | One project | Yes | Nothing. | None | 10 s |
| `simulation_models`<br>List simulation models | nothing | The library of parts | Yes | Nothing. | None | 10 s |
| `artifact_inspect`<br>List or read artifacts | `project` string, `id`? string | One project | Yes | Nothing. | None | 10 s |
| `proposal_inspect`<br>Read proposals | `project` string, `id`? string | One project | Yes | Nothing. | None | 10 s |
| `assembly_plan_inspect`<br>Read the assembly plan | `project` string | One project | Yes | Nothing. | None | 10 s |
| `validation_explain`<br>Explain the rule check | `project` string | One project | Yes | Nothing. | None | 10 s |
| `component_identify`<br>Settle which part is meant | `name` string | The library of parts | Yes | Nothing. | None | 10 s |
| `research_inspect`<br>Read research and where values come from | `id`? string | Research | If "Look up parts" is on | Nothing. | None | 10 s |
| `owned_inspect`<br>Read what the owner has | nothing | What the owner has | If "See your parts" is on | Nothing. | None | 10 s |
| `missing_parts_inspect`<br>Compare a design with what the owner has | `project` string | One project | If "See your parts" is on | Nothing. | None | 10 s |
| `task_context`<br>Read the task | `focus`? string, `room`? integer | The task of this connection | Yes | Counts as read. | None | 10 s |
| `mechanical_inspect`<br>Read the mechanical design | `project` string | One project | Yes | Nothing. | None | 10 s |
| `lab_inspect`<br>Read the plans for the bench | `project` string | One project | Yes | Nothing. | None | 10 s |
| `lab_sessions`<br>Read recorded telemetry | `project` string, `session`? string, `samples`? integer | One project | Yes | Nothing. | None | 10 s |
| `firmware_diagnostics`<br>Read the log of a build | `project` string, `evidence`? string | One project | Yes | Nothing. | None | 10 s |
| `fabrication_inspect`<br>Read the fabrication plan | `project` string | One project | Yes | Nothing. | None | 10 s |
| `engineering_manifest`<br>Read how to work on a design | nothing | Nothing that is stored | Yes | Nothing. | None | 10 s |
| `proposal_list`<br>List proposals briefly | `project` string, `closed`? boolean | One project | Yes | Nothing. | None | 1 min |
| `design_read`<br>Read less, or read what waits | `project` string, `tool` one of a list, `input`? object, `on`? array, `only`? array, `most`? integer | One project | Yes | Nothing. | None | 1 min |

## Research

Looks for documents. It may contact other sites.

| Tool | Takes | Reaches | In a task | Afterwards | Leaves as evidence | Longest |
| --- | --- | --- | --- | --- | --- | --- |
| `research_search`<br>Look for a part outside the library | `query` string | Research | If "Look up parts" is on, counts as a search | May fetch the public product lists of makers. The words stay on this computer. | None | 2 min |
| `research_document_add`<br>Read the document of a part | `url` string, `name` string, `dossier`? string | Research | If "Look up parts" is on, counts as a search | Opens one page and stores its statements for review. | None | 2 min |
| `evidence_submit`<br>Hand in a quote from a document | `project` string, `name` string, `url` string, `title` string, `quote` string, `property`? one of a list, `retrieved` string | One project | If "Look up parts" is on, counts as a search | Stores a quote with its source as not checked. Opens the source only when it is on a list of a maker or shop. | A quote with its source, never a specification | 2 min |

## Calculated

Worked out from stored data. It may keep the result as evidence.

| Tool | Takes | Reaches | In a task | Afterwards | Leaves as evidence | Longest |
| --- | --- | --- | --- | --- | --- | --- |
| `power_budget_calculate`<br>Calculate the power budget | `project` string | One project | If "Calculate and check" is on, counts as a stored result | Stores the budget as evidence. | Power budget, calculated | 20 s |
| `validation_run`<br>Run the electrical checks | `project` string | One project | If "Calculate and check" is on, counts as a stored result | Stores the report as evidence. | Electrical rule check | 20 s |
| `schematic_generate`<br>Write a KiCad schematic | `project` string | One project | No | Writes a schematic file. | Generated file | 1 min |
| `enclosure_export`<br>Build the enclosure model | `project` string | One project | No | Writes model files. | Geometry export | 3 min |
| `revision_compare`<br>Compare revisions | `project` string, `from` integer, `to`? integer | One project | Yes | Nothing. | None | 10 s |
| `replacement_inspect`<br>Compare a replacement | `project` string, `ref` string, `componentId` string | One project | Yes | Nothing. | None | 10 s |
| `project_next_steps`<br>Read what is settled and what comes next | `project` string | One project | Yes | Nothing. | None | 10 s |
| `circuit_inspect`<br>Read the circuit | `project` string, `about`? one of a list, `part`? string, `from`? integer, `limit`? integer | One project | Yes | Nothing. | None | 10 s |
| `power_rails_inspect`<br>Read the supplies | `project` string, `part`? string | One project | Yes | Nothing. | None | 10 s |
| `interface_check`<br>Compare the interface of two parts | `project` string, `a` string, `b` string, `interface`? one of a list | One project | Yes | Nothing. | None | 10 s |
| `wiring_simulation_prepare`<br>Prepare a simulation of the wiring | `project` string, `parts`? array, `drive`? array, `pressed`? array, `loads`? array, `analysis`? several forms | One project | Yes | Nothing. | None | 10 s |
| `mechanical_check`<br>Run the mechanical checks | `project` string, `suppose`? array | One project | Yes | Nothing. It is worked out and not kept. | None | 30 s |
| `mechanical_drawing`<br>Draw a view of the mechanical design | `project` string, `view`? one of a list, `panel`? one of a list | One project | Yes | Nothing. It is worked out and not kept. | None | 30 s |
| `mechanical_solids`<br>Compute the solids of the housing | `project` string | One project | If "Calculate and check" is on, counts as a stored result | Writes model files of the present design, and keeps a record of what was computed. | Geometry export | 3 min |
| `lab_compare`<br>Compare a plan with its readings | `project` string, `plan` string | One project | Yes | Nothing. It is worked out and not kept. | None | 30 s |
| `firmware_plan`<br>Read the firmware plan | `project` string | One project | Yes | Nothing. It is worked out and not kept. | None | 1 min |
| `assembly_order`<br>Work out the assembly order | `project` string | One project | Yes | Nothing. It is worked out and not kept. | None | 30 s |
| `bom_inspect`<br>Read the bill of materials | `project` string | One project | If "See your parts" is on | Nothing. It is worked out and not kept. | None | 30 s |
| `export_inspect`<br>Read what the invention package would hold | `project` string | One project | Yes | Nothing. It is worked out and not kept. | None | 30 s |
| `invention_readiness`<br>Read how far the invention has come | `project` string | One project | Yes | Nothing. It is worked out and not kept. | None | 1 min |
| `invention_identity`<br>Read where each part appears | `project` string | One project | If "See your parts" is on | Nothing. It is worked out and not kept. | None | 30 s |
| `invention_impact`<br>Read what a change makes stale | `project` string, `from`? integer, `to`? integer, `remove`? array, `replace`? array | One project | Yes | Nothing. It is worked out and not kept. | None | 1 min |
| `invention_unverified`<br>Read what is not verified | `project` string | One project | Yes | Nothing. It is worked out and not kept. | None | 1 min |
| `invention_findings`<br>Read every open finding | `project` string | One project | Yes | Nothing. It is worked out and not kept. | None | 1 min |
| `proposal_preview`<br>Try a proposal on what waits | `project` string, `on`? array, `items`? array, `replace`? object, `with`? array, `want`? array, `together`? boolean | One project | Yes | Nothing. It is worked out and not kept. | None | 1 min |

## Simulated

Worked out with a simplified model. It is no measurement.

| Tool | Takes | Reaches | In a task | Afterwards | Leaves as evidence | Longest |
| --- | --- | --- | --- | --- | --- | --- |
| `simulation_run`<br>Run a simulation | `model` string, `engine` one of a list, `params`? object, `project`? string, `text`? string | One project | If "Calculate and check" is on, counts as a stored result | Stores the result as evidence. | Simulation of an idealised circuit | 1 min |
| `circuit_simulate`<br>Simulate a small circuit | `circuit` object, `project`? string | One project | If "Calculate and check" is on, counts as a stored result | Stores the result as evidence. | Circuit simulation | 1 min |
| `wiring_simulation_run`<br>Simulate the wiring | `project` string, `version` integer, `parts`? array, `drive`? array, `pressed`? array, `loads`? array, `analysis`? several forms | One project | If "Calculate and check" is on, counts as a stored result | Stores the result as evidence. | Circuit simulation | 1 min |

## Proposed

Prepares a change. The design stays as it is until you decide.

| Tool | Takes | Reaches | In a task | Afterwards | Leaves as evidence | Longest |
| --- | --- | --- | --- | --- | --- | --- |
| `invention_draft`<br>Draft from an idea | `idea` string | Nothing that is stored | No | Nothing. | None | 15 s |
| `proposal_create`<br>Propose a set of changes | `project` string, `proposal` object | One project | If "Propose changes" is on, counts as a proposal | Stores a proposal that waits for a decision. | None | 10 s |
| `replacement_propose`<br>Propose a replacement | `project` string, `ref` string, `componentId` string | One project | If "Propose changes" is on, counts as a proposal | Stores a proposal that waits for a decision. | None | 20 s |
| `mechanical_propose`<br>Propose mechanical changes | `project` string, `title` string, `reason`? string, `operations` array, `version`? integer | One project | If "Propose changes" is on, counts as a proposal | Stores a proposal that waits for a decision. | None | 20 s |
| `lab_plan_propose`<br>Propose a plan for the bench | `project` string, `title` string, `reason`? string, `operations` array, `version`? integer | One project | If "Propose changes" is on, counts as a proposal | Stores a proposal that waits for a decision. | None | 20 s |
| `firmware_propose`<br>Propose a program from the wiring | `project` string, `want`? array, `version`? integer | One project | If "Propose changes" is on, counts as a proposal | Stores a proposal that waits for a decision. | None | 20 s |
| `assembly_propose`<br>Propose the assembly order | `project` string, `reason`? string, `version`? integer | One project | If "Propose changes" is on, counts as a proposal | Stores a proposal that waits for a decision. | None | 20 s |
| `fabrication_propose`<br>Propose a fabrication plan | `project` string, `title` string, `reason`? string, `operations` array, `version`? integer | One project | If "Propose changes" is on, counts as a proposal | Stores a proposal that waits for a decision. | None | 20 s |
| `invention_plan_propose`<br>Propose the whole plan | `project` string, `version`? integer | One project | If "Propose changes" is on, counts as a proposal | Stores a proposal that waits for a decision. | None | 1 min |
| `proposal_submit`<br>Propose across the workbenches | `project` string, `title` string, `reason`? string, `items`? array, `on`? array, `replace`? object, `with`? array, `want`? array, `together`? boolean, `version`? integer | One project | If "Propose changes" is on, counts as a proposal | Stores a proposal that waits for a decision. | None | 1 min |
| `proposal_revise`<br>Replace your own proposal | `project` string, `id` string, `why` string, `title`? string, `reason`? string, `items`? array, `drop`? array, `on`? array, `replace`? object, `with`? array, `want`? array, `together`? boolean, `receipt`? string, `version`? integer | One project | If "Propose changes" is on, counts as a proposal | Stores a proposal that waits for a decision. | None | 1 min |
| `proposal_withdraw`<br>Take your own proposal back | `project` string, `id` string, `why` string, `receipt`? string | One project | If "Propose changes" is on | Closes your own proposal. It stays in the history as taken back. | None | 10 s |

## Approved

Changes something, and only runs from a button that you press.

| Tool | Takes | Reaches | In a task | Afterwards | Leaves as evidence | Longest |
| --- | --- | --- | --- | --- | --- | --- |
| `firmware_build`<br>Build firmware | `project` string, `tool` one of a list, `fqbn`? string | One project | No | Runs a build tool, which can run code from the project. | Report of the tool | 16 min |
| `schematic_check`<br>Run KiCad ERC | `project` string, `file` string | One project | No | Runs KiCad. | Report of KiCad | 3 min |
| `pcb_check`<br>Run KiCad DRC | `project` string, `file` string | One project | No | Runs KiCad. | Report of KiCad | 3 min |

## Reported

Tells the owner how a task is going, or ends it. It never touches a design.

| Tool | Takes | Reaches | In a task | Afterwards | Leaves as evidence | Longest |
| --- | --- | --- | --- | --- | --- | --- |
| `task_open`<br>Take over a task | `code` string | The task of this connection | Yes | Ties the connection to one task. | None | 10 s |
| `task_progress`<br>Say what you are doing | `text` string | The task of this connection | Yes | Adds a line to the log of the task. | None | 10 s |
| `task_ask`<br>Ask the owner | `question`? string, `options`? array | The task of this connection | Yes | Shows the owner a question. | None | 50 s |
| `task_finish`<br>Hand in the result | `summary` string, `open`? array, `done`? boolean | The task of this connection | Yes | Ends the task. | None | 10 s |

## Entered as a suggestion

Writes an unapproved entry into the design, marked as made by an AI client. You approve or delete it.

| Tool | Takes | Reaches | In a task | Afterwards | Leaves as evidence | Longest |
| --- | --- | --- | --- | --- | --- | --- |
| `project_create`<br>Create a project | `name` string, `summary`? string | The list of projects. In a task only its own | No | Creates an empty project. | None | 10 s |
| `requirements_update`<br>Add or edit requirements | `project` string, `requirements` array | One project | No | Writes an unapproved suggestion into the design. | None | 10 s |
| `component_add_to_project`<br>Add a part to a project | `project` string, `componentId` string, `ref` string, `role`? string, `railId`? string | One project | No | Writes an unapproved suggestion into the design. | None | 10 s |
| `datasheet_reference_add`<br>Add a reference link | `project` string, `title` string, `url` string | One project | No | Writes an unapproved suggestion into the design. | None | 10 s |
| `wiring_connect`<br>Propose a connection | `project` string, `from` object, `to` object, `signal` one of a list, `net`? string, `note`? string | One project | No | Writes an unapproved suggestion into the design. | None | 10 s |
| `firmware_project_create`<br>Set up firmware | `project` string, `framework` one of a list | One project | No | Writes firmware files. Existing files stay. | None | 10 s |
| `firmware_file_write`<br>Write a firmware file | `project` string, `path` string, `text` string, `expected_sha256`? string | One project | No | Writes one firmware file. | None | 10 s |
| `enclosure_generate`<br>Set enclosure parameters | `project` string, `enclosure` object | One project | No | Writes an unapproved suggestion into the design. | None | 10 s |
| `test_plan_generate`<br>Add checks to the test plan | `project` string, `checks` array | One project | No | Writes an unapproved suggestion into the design. | None | 10 s |
| `hardware_measurement_record`<br>Note a measurement | `project` string, `measurement` object | One project | No | Stores a reading that the owner has to confirm. | None | 10 s |
| `project_revision_create`<br>Seal a revision | `project` string, `label` string, `note`? string | One project | No | Stores a revision. | None | 10 s |

## When something goes wrong

A refused or failed call says why in one sentence and changes nothing, unless the table says otherwise. Nothing is tried again on its own except `research_search`, once. The full form of inputs and answers is in the app under **Intelligence**, **Tools**, and at `/api/contracts`.
