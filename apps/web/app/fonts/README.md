# Fonts

Montserrat, Geist, Geist Mono and Dancing Script, as the variable `woff2` Google serves for
the `latin` subset. One file per family: every weight the app uses lives on the `wght` axis,
so the four 400/500/600/700 downloads collapse into one each.

They live here rather than behind `next/font/google` because that loader fetches
fonts.googleapis.com **while webpack runs** and parses the answer with a regular expression.
A build host without egress gets something that does not match and fails with
`Cannot read properties of null (reading '1')` — a message that says nothing about the
network. Staging hit exactly that.

To update one, take the URL from the `/* latin */` block of the css2 API (request it with a
desktop browser User-Agent, or Google answers with `.ttf`):

    curl -A "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/104.0.0.0 Safari/537.36" \
      "https://fonts.googleapis.com/css2?family=Montserrat:wght@400..700&display=swap"

Licence: SIL Open Font License 1.1 for all four — redistribution is permitted, including
bundled in an application.
