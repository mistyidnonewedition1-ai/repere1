# Repère

PWA pour personnes TDAH / TSA : tâches une par une, rappels réguliers, minuteur focus, respiration, suivi d'humeur. Aucune donnée ne quitte l'appareil.

## Envoyer sur GitHub depuis Termux

```bash
pkg update && pkg install git unzip
termux-setup-storage                       # autorise l'accès aux fichiers (une seule fois)
cd ~ && unzip ~/storage/downloads/repere.zip && cd repere

git config --global user.name "TonPseudo"
git config --global user.email "ton@mail.com"

git init -b main
git add .
git commit -m "Première version de Repère"
```

Crée un dépôt vide « repere » sur github.com (sans README), puis :

```bash
git remote add origin https://github.com/TonPseudo/repere.git
git push -u origin main
```
GitHub demande un identifiant et un **token** (Settings → Developer settings → Personal access tokens, droit « repo ») à la place du mot de passe.

## Mettre en ligne (gratuit)

Dépôt → Settings → Pages → Branch `main`, dossier `/ (root)` → Save.
L'app sera sur `https://TonPseudo.github.io/repere/`. Ouvre ce lien sur le téléphone, puis menu du navigateur → « Installer l'application ».

## Limite à connaître

Une PWA sans serveur ne peut pas garantir une notification à heure fixe quand elle est fermée : Chrome Android (app installée) les déclenche environ toutes les 15 min ou plus, quand il le décide. Pour des rappels garantis, il faudra ajouter un serveur de notifications push ou passer par Capacitor (alarmes natives).
