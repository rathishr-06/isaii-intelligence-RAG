
from urllib.parse import urljoin, urlparse, urldefrag
from urllib.robotparser import RobotFileParser
from xml.etree import ElementTree
from ipaddress import ip_address
from socket import getaddrinfo
from bs4 import BeautifulSoup
from collections import deque
from hashlib import sha256
import requests
import time


USER_AGENT = "IsaiiIntelligenceBot/1.0"

MAX_PAGES = 30
MAX_ATTEMPTS = 150
MAX_SITEMAP_URLS = 500
MAX_RESPONSE_BYTES = 2 * 1024 * 1024
MAX_SITEMAP_BYTES = 2 * 1024 * 1024

REQUEST_TIMEOUT = (5, 15)
REQUEST_DELAY = 1.0
MAX_REDIRECTS = 5

BLOCKED_PATHS = (
    "/admin",
    "/login",
    "/logout",
    "/dashboard",
    "/account",
    "/private",
    "/api"
)

IGNORED_EXTENSIONS = (
    ".pdf", ".jpg", ".jpeg", ".png",
    ".gif", ".svg", ".zip", ".mp4",
    ".mp3", ".webp", ".woff", ".woff2",
    ".css", ".js", ".ico", ".xml"
)


def validate_public_url(url):
    """Validate a public HTTP/HTTPS URL and resolve its IP addresses."""

    try:
        parsed = urlparse(url)

        if parsed.scheme not in ("http", "https"):
            raise ValueError("Only HTTP and HTTPS URLs are allowed.")

        if not parsed.hostname:
            raise ValueError("Invalid website hostname.")

        if parsed.username or parsed.password:
            raise ValueError("URL credentials are not allowed.")

        host = parsed.hostname.lower().rstrip(".")

        if host == "localhost" or host.endswith(".local"):
            raise ValueError("Local URLs are not allowed.")

        port = parsed.port

        if port is not None and port not in (80, 443):
            raise ValueError("Non-standard ports are not allowed.")

        try:
            addresses = getaddrinfo(
                host,
                port or (443 if parsed.scheme == "https" else 80)
            )
        except Exception as exc:
            raise ValueError(
                "Could not resolve website hostname."
            ) from exc

        if not addresses:
            raise ValueError("No IP addresses found.")

        for address in addresses:
            ip = ip_address(address[4][0])

            if not ip.is_global:
                raise ValueError(
                    "Private or non-public IP addresses are blocked."
                )

        return host

    except ValueError:
        raise

    except Exception as exc:
        raise ValueError("Invalid website URL.") from exc


def normalize_url(url):
    """Normalize URLs to avoid fragment and query duplicates."""

    try:
        url = urldefrag(url)[0]
        parsed = urlparse(url)

        if parsed.scheme not in ("http", "https"):
            return None

        if not parsed.hostname:
            return None

        if parsed.username or parsed.password:
            return None

        if parsed.port is not None and parsed.port not in (80, 443):
            return None

        path = parsed.path or "/"

        if path.lower().endswith(IGNORED_EXTENSIONS):
            return None

        host = parsed.hostname.lower().rstrip(".")

        if parsed.port and parsed.port not in (80, 443):
            return None

        netloc = host

        if parsed.port and parsed.port != (
            443 if parsed.scheme == "https" else 80
        ):
            netloc = f"{host}:{parsed.port}"

        normalized = parsed._replace(
            netloc=netloc,
            path=path,
            params="",
            query="",
            fragment=""
        ).geturl()

        if normalized.endswith("/") and path != "/":
            normalized = normalized.rstrip("/")

        return normalized

    except Exception:
        return None


def is_blocked_path(path):
    """Block restricted application routes."""

    path = path.lower().rstrip("/") or "/"

    return any(
        path == blocked or path.startswith(blocked + "/")
        for blocked in BLOCKED_PATHS
    )


def fetch_resource(
    session,
    url,
    allowed_host,
    accepted_types=None,
    max_bytes=MAX_RESPONSE_BYTES
):
    """
    Fetch a resource with manual redirect validation and response limits.

    DNS is checked before every connection attempt. This alone is not
    complete DNS-rebinding protection; production deployments should
    additionally enforce outbound network restrictions.
    """

    current_url = url

    for _ in range(MAX_REDIRECTS + 1):

        host = validate_public_url(current_url)

        if host != allowed_host:
            raise ValueError("Cross-domain redirects are blocked.")

        response = session.get(
            current_url,
            timeout=REQUEST_TIMEOUT,
            allow_redirects=False,
            stream=True
        )

        try:
            if response.status_code in (
                301, 302, 303, 307, 308
            ):
                location = response.headers.get("Location")

                if not location:
                    return None

                current_url = urljoin(current_url, location)
                continue

            content_type = response.headers.get(
                "Content-Type", ""
            ).lower()

            if response.status_code >= 400:
                return {
                    "status": response.status_code,
                    "url": current_url,
                    "content": b"",
                    "content_type": content_type
                }

            if accepted_types:
                if not any(
                    accepted in content_type
                    for accepted in accepted_types
                ):
                    return None

            content_length = response.headers.get("Content-Length")

            if content_length:
                try:
                    if int(content_length) > max_bytes:
                        raise ValueError(
                            "Website response exceeds size limit."
                        )
                except ValueError as exc:
                    if "size limit" in str(exc):
                        raise
                    raise ValueError(
                        "Invalid Content-Length header."
                    ) from exc

            body = bytearray()

            for chunk in response.iter_content(
                chunk_size=64 * 1024
            ):
                if not chunk:
                    continue

                body.extend(chunk)

                if len(body) > max_bytes:
                    raise ValueError(
                        "Website response exceeds size limit."
                    )

            return {
                "status": response.status_code,
                "url": current_url,
                "content": bytes(body),
                "content_type": content_type
            }

        finally:
            response.close()

    raise ValueError("Maximum redirect limit exceeded.")


def get_robots(session, base_url, allowed_host):
    """Read robots.txt. Fail closed when it cannot be checked."""

    robots_url = urljoin(base_url, "/robots.txt")

    parser = RobotFileParser()
    parser.set_url(robots_url)

    try:
        result = fetch_resource(
            session,
            robots_url,
            allowed_host,
            accepted_types=("text/plain",),
            max_bytes=256 * 1024
        )

        if result is None:
            raise ValueError("Could not read robots.txt.")

        if result["status"] in (404, 410):
            parser.parse([])
            return parser

        if result["status"] != 200:
            raise ValueError("Robots.txt unavailable.")

        content = result["content"].decode(
            "utf-8",
            errors="replace"
        )

        parser.parse(content.splitlines())

    except Exception:
        parser.parse([
            "User-agent: *",
            "Disallow: /"
        ])

    return parser


def extract_text(html):
    """Extract readable website content."""

    soup = BeautifulSoup(html, "html.parser")

    for element in soup([
        "script",
        "style",
        "noscript",
        "svg",
        "nav",
        "footer",
        "header",
        "form",
        "iframe"
    ]):
        element.decompose()

    title = (
        soup.title.get_text(" ", strip=True)
        if soup.title
        else "Untitled page"
    )

    main = (
        soup.find("main")
        or soup.find("article")
        or soup.body
    )

    if not main:
        return title, ""

    text = main.get_text(
        separator="\n",
        strip=True
    )

    return title, text


def get_canonical_url(soup, current_url, allowed_host):
    """Use a same-domain canonical URL when available."""

    canonical = soup.find(
        "link",
        rel=lambda value: value and "canonical" in value
    )

    if not canonical or not canonical.get("href"):
        return current_url

    candidate = normalize_url(
        urljoin(current_url, canonical["href"])
    )

    if not candidate:
        return current_url

    try:
        if validate_public_url(candidate) == allowed_host:
            return candidate
    except ValueError:
        pass

    return current_url


def discover_sitemap_urls(
    session,
    base_url,
    allowed_host,
    robots
):
    """Discover same-domain pages from sitemap files."""

    candidates = [
        urljoin(base_url, "/sitemap.xml"),
        urljoin(base_url, "/sitemap_index.xml")
    ]

    sitemap_directives = robots.site_maps() or []
    candidates.extend(sitemap_directives)

    sitemap_queue = deque(candidates)
    visited_sitemaps = set()
    discovered = []
    discovered_set = set()

    while (
        sitemap_queue
        and len(discovered) < MAX_SITEMAP_URLS
        and len(visited_sitemaps) < 20
    ):
        sitemap_url = sitemap_queue.popleft()

        normalized_sitemap = normalize_url(sitemap_url)

        if not normalized_sitemap:
            continue

        if normalized_sitemap in visited_sitemaps:
            continue

        visited_sitemaps.add(normalized_sitemap)

        try:
            if validate_public_url(normalized_sitemap) != allowed_host:
                continue

            if not robots.can_fetch(
                USER_AGENT,
                normalized_sitemap
            ):
                continue

            result = fetch_resource(
                session,
                normalized_sitemap,
                allowed_host,
                accepted_types=(
                    "xml",
                    "text/plain"
                ),
                max_bytes=MAX_SITEMAP_BYTES
            )

            if not result or result["status"] != 200:
                continue

            root = ElementTree.fromstring(
                result["content"]
            )

            root_type = root.tag.split("}")[-1]

            for element in root.iter():
                if element.tag.split("}")[-1] != "loc":
                    continue

                if not element.text:
                    continue

                location = element.text.strip()

                if root_type == "sitemapindex":
                    sitemap_queue.append(location)
                    continue

                page_url = normalize_url(location)

                if not page_url or page_url in discovered_set:
                    continue

                if validate_public_url(page_url) != allowed_host:
                    continue

                discovered_set.add(page_url)
                discovered.append(page_url)

                if len(discovered) >= MAX_SITEMAP_URLS:
                    break

        except Exception:
            continue

    return discovered


def crawl_website(start_url, max_pages=MAX_PAGES):
    """Crawl permitted public HTML pages from one domain."""

    if not 1 <= max_pages <= MAX_PAGES:
        raise ValueError(
            f"max_pages must be between 1 and {MAX_PAGES}."
        )

    base_url = normalize_url(start_url)

    if not base_url:
        raise ValueError("Invalid website URL.")

    allowed_host = validate_public_url(base_url)

    session = requests.Session()
    session.trust_env = False

    session.headers.update({
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/xhtml+xml"
    })

    pages = []
    attempted = set()
    indexed_urls = set()

    try:
        robots = get_robots(
            session,
            base_url,
            allowed_host
        )

        if not robots.can_fetch(USER_AGENT, base_url):
            raise ValueError(
                "Robots.txt does not permit crawling this website."
            )

        sitemap_urls = discover_sitemap_urls(
            session,
            base_url,
            allowed_host,
            robots
        )

        queue = deque([base_url])

        for sitemap_url in sitemap_urls:
            if sitemap_url != base_url:
                queue.append(sitemap_url)

        while (
            queue
            and len(pages) < max_pages
            and len(attempted) < MAX_ATTEMPTS
        ):
            url = queue.popleft()
            url = normalize_url(url)

            if not url or url in attempted:
                continue

            attempted.add(url)

            parsed = urlparse(url)

            if is_blocked_path(parsed.path):
                continue

            if validate_public_url(url) != allowed_host:
                continue

            if not robots.can_fetch(USER_AGENT, url):
                continue

            try:
                result = fetch_resource(
                    session,
                    url,
                    allowed_host,
                    accepted_types=(
                        "text/html",
                        "application/xhtml+xml"
                    )
                )

                if not result or result["status"] != 200:
                    continue

                final_url = normalize_url(result["url"])

                if not final_url:
                    continue

                if final_url in indexed_urls:
                    continue

                if not robots.can_fetch(USER_AGENT, final_url):
                    continue

                html = result["content"].decode(
                    "utf-8",
                    errors="replace"
                )

                soup = BeautifulSoup(html, "html.parser")

                robots_meta = soup.find(
                    "meta",
                    attrs={"name": "robots"}
                )

                if robots_meta:
                    directives = robots_meta.get(
                        "content", ""
                    ).lower()

                    if "noindex" in directives:
                        continue

                title, content = extract_text(html)

                canonical_url = get_canonical_url(
                    soup,
                    final_url,
                    allowed_host
                )

                if len(content.strip()) < 100:
                    continue

                if canonical_url in indexed_urls:
                    continue

                indexed_urls.add(canonical_url)

                pages.append({
                    "url": canonical_url,
                    "title": title,
                    "content": content
                })

                for link in soup.find_all("a", href=True):

                    next_url = normalize_url(
                        urljoin(final_url, link["href"])
                    )

                    if not next_url:
                        continue

                    next_parsed = urlparse(next_url)

                    if next_parsed.hostname != allowed_host:
                        continue

                    if is_blocked_path(next_parsed.path):
                        continue

                    if (
                        next_url not in attempted
                        and next_url not in queue
                    ):
                        queue.append(next_url)

            except (
                requests.RequestException,
                ValueError
            ):
                continue

            except Exception:
                continue

            time.sleep(REQUEST_DELAY)

        return pages

    finally:
        session.close()
