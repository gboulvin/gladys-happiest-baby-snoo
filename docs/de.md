# Happiest Baby Snoo

Snoo Smart-Babybett: Schaukelstufe, weißes Rauschen, Schlafzustände

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **Happiest Baby Snoo** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Reiter **Konfiguration** und geben Sie **E-Mail** und **Passwort** Ihres Kontos der Happiest-Baby-App (Snoo) ein. Sie bleiben in Ihrem Gladys und werden nur an Happiest Baby gesendet (Cloud-Verbindung, Internet nötig). Optional stellen Sie die **Dauer des weißen Rauschens** ein, wenn es von Gladys gestartet wird (5 bis 180 Minuten). Speichern Sie und klicken Sie auf **Verbindung testen**: Die Integration zeigt die Anzahl der gefundenen Snoo.

## Nutzung

Jeder Snoo des Kontos erscheint im Reiter Erkennung: Fügen Sie ihn zu Gladys hinzu. Er bietet:

- **Schaukeln** (an/aus) und **Schaukelstufe** (0 gestoppt, 1 Basis, 2 bis 5 = Stufen 1 bis 4);
- **Stufe halten**, um die aktuelle Stufe beizubehalten (der Snoo muss laufen);
- **Weißes Rauschen** (an/aus);
- **Schlafstatus** (baseline, level1, timeout...) und **Restzeit** in Sekunden;
- **Linker / rechter Sicherheitsclip offen** (1 = Clip gelöst).

Der Zustand ist live (die Integration hört den Snoo über die Cloud ab), und der Snoo wird jede Minute nach seinem Zustand gefragt. Befehle setzen voraus, dass der Snoo online ist.

## Szenen und Dashboards

- **Auslöser**: _Schlafstatus geändert_ (Filter auf Snoo und neuen Zustand), _Baby weint_, _Sicherheitsclip geöffnet_ (Filter auf die Seite).
- **Aktionen**: _Schaukelstufe einstellen_ (Stopp, Basis, Stufen 1 bis 4), _Weißes Rauschen einstellen_ (an/aus und Dauer), _Status aktualisieren_. Jede liefert `sent`.
- **Widget** _Snoo-Babybett_: Stufe, Schlafstatus und weißes Rauschen, mit Tasten zum Starten / Stoppen und für das Rauschen.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder öffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-happiest-baby-snoo/issues).

Inoffizielle Integration, nicht mit Happiest Baby verbunden. Sie nutzt dieselbe Cloud-API wie die Snoo-App, die Happiest Baby jederzeit ändern kann.
