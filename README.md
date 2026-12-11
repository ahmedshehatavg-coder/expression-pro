# Expression Pro

Free After Effects panel: a chat that writes expressions and keyframes for you.
Understands Egyptian Arabic, Arabic and English.

Developer: Ahmed Shehata (أحمد شحاتة) - https://ahmedshehatastudio.com - https://www.instagram.com/ahmedfilmmaker.1/

## Install (Windows)
1. Download `ExpressionPro_Setup.exe` from the website: https://ahmedshehatastudio.com
2. Run it (if Windows shows a blue screen: More info, then Run anyway).
3. Restart After Effects, then Window > Extensions > Expression Pro.
4. First run: click "Get free key", create a free Google AI Studio API key and paste it. It is saved once, on your computer only.

## What it does
- Describe what you want, get an expression, press Apply.
- Number counters as keyframes (for example: counter from 1 to 100): a Slider with two keyframes you can move.
- The chat and the API key are kept between sessions in `%APPDATA%\ExpressionPro`.

## Build
`.github/workflows/build.yml` builds `ExpressionPro_Setup.exe` with NSIS and publishes it as a GitHub Release on every push to `main`.
