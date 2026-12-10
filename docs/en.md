# Happiest Baby Snoo

Snoo smart bassinet: rocking level, white noise, sleep states

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Happiest Baby Snoo** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab and enter the **e-mail** and **password** of your Happiest Baby (Snoo) app account. They stay in your Gladys and are only sent to Happiest Baby (cloud connection, internet required). Optionally set the **white noise duration** used when the white noise is started from Gladys (5 to 180 minutes). Save, then use **Test the connection**: the integration shows how many Snoo it found.

## Usage

Each Snoo of the account appears in the Discovery tab: add it to Gladys. It exposes:

- **Rocking** (on/off) and **Rocking level** (0 stopped, 1 baseline, 2 to 5 = levels 1 to 4);
- **Hold level**, to keep the current level (the Snoo must be running);
- **White noise** (on/off);
- **Sleep state** (baseline, level1, timeout...) and **Time left** in seconds;
- **Left / right safety clip open** (1 = the clip is unfastened).

The state is live (the integration listens to the Snoo through the cloud) and the Snoo is asked for its state every minute. Commands need the Snoo to be online.

## Scenes and dashboards

- **Triggers**: _Sleep state changed_ (filter on the Snoo and the new state), _Baby is crying_, _Safety clip opened_ (filter on the side).
- **Actions**: _Set the rocking level_ (stop, baseline, levels 1 to 4), _Set the white noise_ (on/off and duration), _Refresh the status_. Each returns `sent`.
- **Widget** _Snoo bassinet_: level, sleep state and white noise, with start / stop and white noise buttons.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-happiest-baby-snoo/issues).

This is an unofficial integration, not affiliated with Happiest Baby. It uses the same cloud API as the Snoo app, which Happiest Baby may change at any time.
