# Deploying PrepNest

The simplest and cheapest setup is **one small Linux server** that runs everything: the app, the PostgreSQL database and the web server. You open it by its IP address, and no domain is needed. One server with 2 GB of memory easily handles 20–30 learners.

## 1. Rent a server

Pick **Ubuntu 24.04** with at least **1 GB RAM** (512 MB is too small). PrepNest's data is tiny, so the cheapest plan that meets this is enough.

| Provider | Plan | Approx. cost / month | Notes |
|---|---|---|---|
| **Oracle Cloud "Always Free"** (Mumbai/Hyderabad) | Ampere A1 (Arm), up to 4 cores / 24 GB | **₹0** | Try this first. Sign-up needs a card (not charged). Free capacity is sometimes "out of stock": retry later or another region. Also open ports 80/443 (see below). |
| **Hetzner Cloud** (Germany/Finland) | CX22: 2 vCPU / 4 GB | about €4 (≈ ₹400) | Cheapest paid plan for its size. Server is in Europe, so pages take a fraction of a second longer from India, which is fine for studying. |
| **Vultr** (Mumbai) | Cloud Compute 1 GB | about ₹590 with GST | Cheapest well-known option with a server in India. |

Prices change, so check them on the provider's site. On a 1 GB server the setup adds swap, and the first build just takes a few minutes longer.

**Oracle only:** Oracle has two extra firewalls. In the console, open the server's **Virtual Cloud Network → Security List** and add ingress rules for TCP ports 80 and 443 from `0.0.0.0/0`. On the server, before running the setup script, run:
`sudo iptables -I INPUT 6 -p tcp -m multiport --dports 80,443 -j ACCEPT && sudo netfilter-persistent save`.
Connect as `ubuntu` (not root) and run the script with `sudo bash setup-server.sh ...`.

When creating the server, add your SSH key or note the root password, and write down its **public IP address**.

## 2. Put the code on GitHub

On your laptop, in the project folder (see README → "Push to GitHub"), push to a **private** repository. `.env.local` is never committed.

## 3. Run the setup script on the server

Copy the script to the server, then connect and run it:

```bash
scp deploy/setup-server.sh root@<IP>:      # from your laptop, in the project folder (Oracle: ubuntu@<IP>)
ssh root@<IP>
bash setup-server.sh git@github.com:<you>/<repo>.git
```

The script asks you once to add a **deploy key** to GitHub. It prints the key; paste it in the repository under **Settings → Deploy keys → Add deploy key**, then press Enter. After that it:

- installs Node.js 22, PostgreSQL and Caddy;
- creates the database with a random password, and writes `/opt/prepnest/.env.local` with a fresh `SESSION_SECRET`;
- builds the app and runs it as a service that restarts by itself (also after a reboot);
- sets up **free HTTPS without a domain**: `https://1-2-3-4.sslip.io` for the server `1.2.3.4`. Typing just `http://1.2.3.4` forwards there;
- opens only SSH, HTTP and HTTPS in the firewall;
- backs the database up every day to `/var/backups/prepnest` and keeps 14 days.

It ends by printing the link. Share that link with your friends.

## 4. First sign-in

1. Open the link and sign in as `admin@prepnest.app` / `PrepNest@2026`. You must choose a new password straight away.
2. Friends click **Create account** on the sign-in page. Or add them yourself on the **Admin** page.

## Everyday tasks

| Task | Command (on the server) |
|---|---|
| Deploy new changes after `git push` | `sudo bash /opt/prepnest/deploy/update.sh` |
| See the logs | `journalctl -u prepnest -f` |
| Restart | `sudo systemctl restart prepnest` |
| Turn on the tutor | add `OPENAI_API_KEY=sk-...` to `/opt/prepnest/.env.local`, then restart |
| Change the daily limits | `PREPNEST_AI_DAILY_LIMIT=50`, `PREPNEST_AI_APP_DAILY_LIMIT=1000` in `.env.local`, then restart |
| Close sign-up | `ALLOW_SIGNUP=false` in `.env.local`, then restart |
| Restore a backup | `sudo -u postgres pg_restore --clean -d prepnest /var/backups/prepnest/prepnest-YYYY-MM-DD.dump` |

When you add the OpenAI key, also set a **monthly budget limit** in your OpenAI account (Settings → Limits).

## If something goes wrong

- **The sslip.io HTTPS address doesn't open.** Check that ports 80 and 443 are open in the provider's own firewall, if it has one. Then run `journalctl -u caddy -n 50`.
- **You want plain HTTP on the IP instead of HTTPS.** Replace `/etc/caddy/Caddyfile` with:
  ```
  :80 {
    reverse_proxy 127.0.0.1:3000
  }
  ```
  Then run `sudo systemctl reload caddy`. Sign-in still works over plain HTTP, but passwords travel unencrypted, so HTTPS is better.
- **Forgot the admin password.** Add `ADMIN_PASSWORD_RESET=true` and `ADMIN_PASSWORD=<new one>` to `.env.local`. Restart, sign in, then remove both lines.
- **Build runs out of memory** (1 GB servers). The script adds 2 GB of swap. Check it with `swapon --show`.
- **The app can't reach the database.** Run `sudo systemctl status postgresql` and check `DATABASE_URL` in `.env.local`.

## Security notes

- `.env.local` holds the database password and session secret. It stays on the server (mode 600) and is never in Git.
- Changing `SESSION_SECRET` signs everyone out, which is harmless.
- Sign-in is rate-limited: 10 wrong passwords per email in 15 minutes, and 5 sign-ups per network per hour. Tutor use is limited per learner and per day for the whole app.
- Keep the server updated now and then: `sudo apt update && sudo apt upgrade -y`, then `sudo reboot`.

## Alternative: hosted services (no server to manage)

You can also run the app on **Vercel** or **Render**, with a hosted **Neon** Postgres database.
- Set `DATABASE_URL` (Neon's pooled connection string), `SESSION_SECRET` and the optional settings from `.env.example` as environment variables.
- Render reads `render.yaml`.
- Render's free web service sleeps when idle, and its free Postgres is deleted after 30 days.
- For a small private group, the single server above is simpler and keeps everything in one place.
