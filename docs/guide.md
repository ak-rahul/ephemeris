# Ephemeris: a guide

Ephemeris is a live almanac of everything in orbit. It draws the seventeen thousand or so tracked satellites, rocket bodies and pieces of debris around a 3D Earth, where they are at this moment. It also answers the questions people ask about them: what is overhead, what can be seen tonight, when a given satellite passes, and how it moves.

It runs in the browser and works out every position on your own device. No account is needed. Your location is kept on your device, and is sent nowhere unless you turn on the cloud forecast.

How it works under the hood is in [how-it-works.md](how-it-works.md).

---

## Contents

1. [The globe](#the-globe)
2. [Your location](#your-location)
3. [Finding a satellite](#finding-a-satellite)
4. [What is overhead](#what-is-overhead)
5. [What to see tonight](#what-to-see-tonight)
6. [Lately: launches and re-entries](#lately-launches-and-re-entries)
7. [A satellite's page](#a-satellites-page)
8. [Passes](#passes)
9. [Close approaches](#close-approaches)
10. [Turning time](#turning-time)
11. [Sky view](#sky-view)
12. [Alerts and reminders](#alerts-and-reminders)
13. [Sharing and pictures](#sharing-and-pictures)
14. [Layers](#layers)
15. [Offline and installing](#offline-and-installing)
16. [Keyboard](#keyboard)
17. [How accurate it is](#how-accurate-it-is)
18. [Privacy](#privacy)

---

## The globe

The globe is the Earth as it is now. The day side shows NASA's Blue Marble imagery and the night side shows city lights (Black Marble). The terminator sits where the Sun actually is. The Moon, Sun and the bright stars are in their true directions.

Every satellite is a dot, coloured by its kind (stations, navigation, weather, Starlink and so on). A dot is bright while the satellite is in sunlight and dim while it is in Earth's shadow.

- **Drag** to turn the globe, **scroll or pinch** to zoom.
- **Click or tap a dot** to select that satellite. Hovering a dot names it.
- A selected satellite shows its orbit, its ground track (the last orbit and the next) and its coverage footprint, the area of Earth from which it is above the horizon.
- In the close-up view, the ISS and Hubble are drawn with NASA's 3D models, and other satellites with simple stand-in models.

## Your location

Most of the app's answers depend on where you stand. Choose **Your location** in the links row, then either:

- **Use my current location**: asks the browser for it.
- Type a **city or town**. The list (cities of 100,000 people or more, and every capital) is searched on your device, so the name you type is not sent anywhere. Add a comma and a country or state to narrow it: "London, Canada".
- Type a **latitude and longitude**.

To come back to a place without searching again, give it a name under **Keep where you are as** ("Home", "the cabin"). Your places then sit at the top of the window, a tap each, with a cross to forget one. Up to eight are kept; saving a name again, or a new name at the same spot, replaces the old one.

Once set, the link reads **From** followed by your coordinates, or by the place's name if you have kept it. Times are then shown in your location's own time zone, even when the device is set to another one. Your location is stored only in this browser, and changes in one tab follow in the others.

## Finding a satellite

Press **/** or choose **Find a satellite** (**Find** on a phone). Search works by name, by common name (for example "Hubble" for HST, or "Tiangong"), by NORAD catalogue number and by international designator (such as 1998-067A). Before you type, your starred satellites are offered first, then the best-known ones.

## What is overhead

The **Overhead now** tab lists every satellite more than 10° above your horizon, highest first, with its elevation and compass bearing. The list refreshes every second. Choosing a row selects that satellite.

Without a location set, this tab shows the catalogue instead: how many objects there are of each kind.

## What to see tonight

The **Tonight** tab lists the passes worth going outside for in the next 24 hours. A pass is listed only when the satellite is in sunlight and your sky is dark (the Sun at least 6° below the horizon), because only then can it be seen with the naked eye.

- **Highlights**: the International Space Station, China's Tiangong station, Hubble, your starred satellites (marked with a star), and Starlink "trains". A train is a newly launched batch of Starlink satellites still flying in a line, one behind another. It is listed once, as "Starlink train", with how many are in the line.
- **All bright objects**: also the brighter rocket bodies and satellites, when they peak above 30°.

**Your sky** says how much light there is where you watch from, and leaves out what you would not see through it:

- **Dark**: every pass that is sunlit against a dark sky.
- **Suburbs**: only passes of magnitude 2 or brighter.
- **City**: only passes of magnitude 0 or brighter, which in practice means the stations at their best.

Only the stations and Hubble have a brightness estimate, so under Suburbs or City everything else is left out, Starlink trains included. The choice is kept in this browser.

Each row gives:

- the time it first becomes visible;
- its highest point and where (for example "Max 62° NE");
- where it rises and sets on the compass;
- for the stations, Hubble and other well-known objects, an estimate of its brightness (magnitude: lower is brighter; Venus is about −4);
- how long it can be seen.

The bell sets an alert and the calendar icon adds the pass to your calendar. The calendar icon above the list adds every pass still to come at once, as one file.

The share icon above the list turns the passes still to come into a short message, to send to whoever is coming out with you. It gives one line per pass, with the time, how long it lasts, where it rises and sets, how high it gets and its brightness. It also says which time zone the times are in, and names your place if you have kept it by name. It never includes your coordinates. On a phone it opens the share sheet; elsewhere it copies the message to paste.

Above the list, a line names the Moon and bright planets in the sky at the time of the first pass, since these are often mistaken for satellites. When nothing passes, it names those up once the sky is dark.

**Cloud forecast** (off by default) adds the forecast cloud cover for the hour of each pass, from Open-Meteo. Turning it on sends your location, rounded to about 10 km, to Open-Meteo.

If the clock moves past the list (you turned time, or left the page open), a banner offers to work it out again from the new time.

## Lately: launches and re-entries

The **Lately** tab shows how the catalogue is changing:

- **Newest launches**: the latest launches in the catalogue, with the launch date and site and how many of its objects are in orbit.
- **Coming down**: objects low enough (perigee under 250 km) and falling fast enough that they will re-enter soon. Each shows its perigee and how many kilometres a day it is losing.

## A satellite's page

Selecting a satellite replaces the side page with its own. The **star** at its top keeps it among your favourites: it is offered first in Find, and its passes join Tonight's highlights. Stars are kept in this browser, and **S** stars or unstars from the keyboard.

With a location set, a low-orbit satellite's page says under its name when it can next be seen by eye from you, in the next three days, and how high it climbs: "Visible from you in 3 hours (Sat, Dec 5, 19:42), up to 63° NE". The **Passes** tab has every pass, seen or not.

The page has four tabs:

- **Now**: altitude, speed, the point on Earth it is over, and whether it is sunlit. With a location set, it also shows where to look: elevation, azimuth and range. **Fly to close-up view** follows the satellite through day and shadow. Press **F** to do the same from the keyboard.
- **Passes**: its coming passes over you (see below).
- **Orbit**: period, inclination, apogee, perigee, eccentricity and the other orbital elements, and the close-approach search.
- **Data**: the catalogue record (type, owner, launch date and site, size), the age of its orbital elements, and the elements themselves as TLE and OMM, ready to copy.

## Passes

The **Passes** tab lists the satellite's passes with peaks above 10°. It covers the next three days for low orbits and two for others. Each pass shows:

- its rise, peak and set, with times and compass directions;
- whether it can be seen: visible, in daylight, or in Earth's shadow.

Opening a pass draws a **sky chart**. The chart shows its path across your sky, the horizon circle and compass, and the Moon and planets at its peak. The globe shows the same pass from above: a green line over the ground the satellite crosses from rise to set, brighter where it can be seen. **Watch on the globe** sets the clock to a minute before it rises. From there you can also set an alert or add it to your calendar.

## Close approaches

On the **Orbit** tab, **Search the next 24 hours** finds every object that comes within 25 km of the selected one in the next day. Only objects whose range of heights overlaps the satellite's can come close, so the search checks those alone: about a thousand for the ISS, several thousand for a Starlink. It runs in the background and shows its progress. Results are listed closest first, with the time and distance, and choosing one selects that object. The list says when it was searched from. If you have turned time more than an hour away since, it says so, and **Search again** starts from the time shown.

Public orbital elements are good to about a kilometre at best, and worse the older they are. These are near misses as public data sees them, not collision warnings. Satellite operators screen with far finer data.

## Turning time

The time bar under the globe shows the simulated moment:

- **Pause** or play with the button or **Space**.
- **Speed**: 1×, 10×, 1 minute a second, 10 minutes a second or 1 hour a second (keys **1** to **5**).
- **Drag the ruler** to scrub up to 48 hours either way. Its label shows how far you are from now ("+5.0 hours").
- **Live** (or **L**) returns to the present.

Everything follows the simulated time: the globe, the lists, the passes and the sky view.

## Sky view

**Sky view** (under **More** on a phone) draws the sky as seen from your location: satellites above the horizon, the Moon, the planets and the Sun, over the horizon and its compass points.

- On a phone, **hold it up to the sky** and the view follows it, upright or turned sideways. On iPhone, allow motion access when asked. The compass can be a few degrees off. Waving the phone in a figure of eight settles it.
- On a computer, **drag** or use the **arrow keys** to look around. **Shift** with an arrow key takes a finer step.
- After dark, satellites in Earth's shadow are drawn faint, because they cannot be seen.
- **Tap a satellite** to select it on the globe. **Escape** closes the view.
- The Sun is marked with a warning. Never look at it.
- With a screen reader, the view is read as a list: where it points, then what is in it, with each satellite's height, direction and whether it is sunlit.

## Alerts and reminders

- **Alerts**: the bell on a pass gives a notification five minutes before it starts. The first time, the browser asks for permission. Alerts work while the app is open in any tab, including a background one: the tab's title is flagged with a bell. Clicking the notification brings the app forward on that satellite. Pending alerts are listed under **Alerts** in the links row, where they can be removed.
- **Calendar**: the calendar icon downloads the pass as an `.ics` event that any calendar app can add. The event covers the visible part of the pass and says where the satellite rises, peaks and sets. A reminder fires ten minutes before.

## Sharing and pictures

- **Share** (the link icon on a satellite's page) makes a link that opens Ephemeris on that satellite. If you have turned time, the link can also keep that moment. You can choose to include your location, which is off by default. Whoever opens a link with a location is offered that place, and passes stay for their own location unless they choose **Use it**.
- **Picture** saves the globe as it is now as a PNG, with a caption band giving the satellite's name and the local and UTC time. On a phone or tablet it opens the share sheet, to save to Photos or send straight away.

## Layers

**Layers** chooses what the globe shows:

- **Categories**: space stations, navigation, weather, Earth observation, science, geostationary, amateur radio, Iridium, OneWeb, Kuiper, Starlink, bright objects and other active satellites. Each can be shown or hidden, or shown alone.
- **Orbits**: low, medium, geostationary and elliptical.
- **Overlays** for the selected satellite: orbit, ground track and coverage footprint.
- **Cinematic effects**: glow, smoothing and vignette. These are on by default except on low-power devices.
- **Miles**: distances and speeds in miles instead of kilometres. It starts on where the browser's language is set to the United States or the United Kingdom.

When something is hidden, **Show all** brings everything back. Your choices are remembered.

## Offline and installing

After one visit, Ephemeris works without a connection. Satellites keep moving from the last orbital elements downloaded, which stay good for several days. Where the browser offers it, **Install** adds Ephemeris as an app with its own window and icon.

## Keyboard

| Key       | Does                                    |
| --------- | --------------------------------------- |
| `/`       | Find a satellite                        |
| `Space`   | Pause or resume time                    |
| `L`       | Back to live time                       |
| `1` – `5` | Time speed, 1× to 1 hour a second       |
| `F`       | Close-up view of the selected satellite |
| `S`       | Star or unstar the selected satellite   |
| `V`       | Open the sky view                       |
| `Esc`     | Clear the selection, or close a view    |
| Arrows    | Look around in the sky view             |

## How accurate it is

- **Positions** come from the published orbital elements, propagated with SGP4, the model they are made for. For a low orbit, expect about a kilometre of error at the elements' epoch, growing by a few kilometres a day after it. The **Data** tab shows how old a satellite's elements are. The catalogue is refreshed every two hours.
- **Pass times** are good to a few seconds when the elements are fresh. A pass can shift by a minute or more for a satellite that is manoeuvring or falling fast.
- **Brightness** is an estimate. A satellite's brightness depends on its shape and attitude, which public data does not give.
- **The Moon and planets** are good to a fraction of a degree, plenty for finding them in the sky. Planet positions use JPL's approximate orbits, valid for 1800 to 2050.
- **Re-entry** in "Coming down" is a sign of what is falling fast, not a prediction of when or where it will come down.

## Privacy

- Your location, alerts, starred satellites and settings are stored in your browser only.
- Finding a place by name searches a list kept on your device: what you type is not sent anywhere.
- Orbital elements and catalogue records are fetched through Ephemeris's own server from CelesTrak. Your location is never part of those requests.
- The cloud forecast, only when turned on, sends your location rounded to about 10 km to Open-Meteo.
- A shared link carries your location only if you switch that on for the link.
- There are no accounts, no analytics and no third-party scripts.
