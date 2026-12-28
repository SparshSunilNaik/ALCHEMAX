# Moving, backing up and restoring

There are two ways to take your work somewhere else. They do different things.

| | Project file | Backup |
| --- | --- | --- |
| Holds | One project | All projects, evidence, readings, history and generated files |
| Made with | Projects, then Export | Settings, then "Back up now", or `npm run backup` |
| Use it to | Share a design, or copy it | Move to a new computer, or undo a disaster |
| Afterwards | A design to check again | Exactly what you had |

## Backup

```
npm run backup                      # to data/backups/<date>
npm run backup -- /Volumes/usb/deck # to a folder of your choice
npm run backup -- --check <folder>  # reads every file again
```

ALCHEMAX may keep running. The database is copied as one consistent moment, the copy is checked, and every file gets a SHA-256 checksum in `manifest.json`. The session key and earlier backups are left out. An existing folder is never overwritten.

If something in your data can no longer be read, for example after a disk error, the backup is made all the same, holds everything as it is, and names each damaged record: projects, revisions, proposals, your own parts, what you own, and research.

A backup on the same disk does not survive the disk. Copy it somewhere else as well. Backups are not encrypted.

## Restore

```
npm run restore -- <backup> <new folder>
ALCHEMAX_DATA=<new folder> npm start
```

Every checksum is compared before anything is written. The target has to be empty.

When a backup holds a record that cannot be read, the restore stops and names it. Add `--with-damaged` to restore all the rest. The damaged record comes along as it is, ALCHEMAX names it, and the other projects work.

To put a backup in the place of existing data, stop ALCHEMAX and add `--replace`. It asks you to type a word in a terminal, so a script or an AI client cannot do it. The data from before is moved aside to `<folder>.before-restore-<date>` and is never deleted.

Backups from an older version work. The database is brought forward on first start, and a copy from before that step stays next to it, for example as `alchemax.db.before-v6`. A backup from a newer version is refused.

## Project file

The file is JSON with `"format": "alchemax-project"` and a version.

| Version | Written by | Content |
| --- | --- | --- |
| 1 | 0.9 | Design, own parts, revisions, evidence, measurements, notes, files |
| 2 | 1.0 | The same, plus the assembly log and proposals |
| 3 | 1.1 | The same, plus parts that were replaced and the documents that your own parts were read from |

Versions 1.1 and 1.2 read all three. What you own, reviews in progress, copied documents, conversations, drafts and the memory of a project stay on your computer. The design includes requirements, parts, quotes, connections, table layout, annotations, circuits, stages and assembly steps.

On import, a project does not bring trust with it:

- Its firmware does not run until you allow it.
- Parts that come with it count as reported by somebody else, never as verified.
- Checks, assembly steps and stages go back to open. Nobody at this computer saw them happen.
- Evidence, readings, the assembly log and proposals are kept in `artifacts/imported-history.json` for reading, or under the next free name when the project had travelled before. They do not count as evidence here.
- Links, results of build tools, paths with more than eight parts and names with unusual signs do not go into the file. The export names what it left out, and the file has a note about it: also files that lie beside the folders `firmware`, `pcb` and `artifacts`, and revisions or proposals that cannot be read. Your sources go in first, so thousands of generated files cannot push them out. A backup holds everything.
- A file with a wrong checksum, an unexpected path or a part that differs from your catalogue is refused, and nothing is imported.

## When something goes wrong

- **ALCHEMAX stopped during a job.** The job is marked as interrupted on the next start, and nothing is concluded from it.
- **A generated file was changed by hand.** Open the project, then History, then "Compare with their checksums".
- **A backup or restore stopped halfway.** What was unfinished has a name that ends in `.partial`. It is never used.

## Updating

The first start of a new version upgrades the database. It first copies the old one beside it: `data/alchemax.db.before-v3` for 1.0, `data/alchemax.db.before-v5` for 1.1, and `data/alchemax.db.before-v6` for 1.2. An older version cannot open the upgraded database and says so. To go back, stop ALCHEMAX, move the new database away and rename the copy to `alchemax.db`. Anything you added since is only in the new one.
