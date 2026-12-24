#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Push the Finnish Learn relaunch article to the WeChat Official Account draft box.

Default is a dry run (no network calls):

    python3 articles/push_draft.py

To really create the draft:

    python3 articles/push_draft.py --execute

Credentials are read from ~/.workbuddy/wechat.env (WECHAT_APPID / WECHAT_SECRET /
WECHAT_AUTHOR). The cover is uploaded as a permanent image material so it can be
used as thumb_media_id. Inline images in the article, if any, are uploaded via
media/uploadimg and their src values are replaced with WeChat URLs.
"""
import argparse
import json
import mimetypes
import os
import re
import sys
import urllib.parse
import urllib.request
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
ENV = os.path.expanduser("~/.workbuddy/wechat.env")
HTML = os.path.join(HERE, "finnish-learn-update.html")
COVER = os.path.join(HERE, "cover-update.png")
API = "https://api.weixin.qq.com"

TITLE = "从背单词，到走一趟芬兰"
DIGEST = "原创连载《第四只杯子》、芬兰之旅、成就与周报，新增 PWA 桌面应用，附 11 张手机实拍。"
CONTENT_SOURCE_URL = "https://sisumind.org/finnish-learn/"


def read_env():
    cfg = {}
    with open(ENV, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            cfg[key.strip()] = value.strip().strip("\"'")
    for key in ("WECHAT_APPID", "WECHAT_SECRET"):
        if not cfg.get(key):
            raise RuntimeError("wechat.env missing " + key)
    return cfg


def http_json(url, payload=None):
    data = None
    headers = {"User-Agent": "finnish-learn-wechat-draft/1.0"}
    if payload is not None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json; charset=utf-8"
    req = urllib.request.Request(
        url, data=data, headers=headers, method="POST" if data else "GET"
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def http_upload(url, path, field="media"):
    boundary = "----wb" + uuid.uuid4().hex
    ctype = mimetypes.guess_type(path)[0] or "application/octet-stream"
    fname = os.path.basename(path)
    with open(path, "rb") as f:
        content = f.read()
    body = (
        ("--%s\r\n" % boundary).encode()
        + ('Content-Disposition: form-data; name="%s"; filename="%s"\r\n'
           % (field, fname)).encode()
        + ("Content-Type: %s\r\n\r\n" % ctype).encode()
        + content
        + ("\r\n--%s--\r\n" % boundary).encode()
    )
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={
            "Content-Type": "multipart/form-data; boundary=" + boundary,
            "User-Agent": "finnish-learn-wechat-draft/1.0",
        },
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def extract_content(html):
    match = re.search(r"<body[^>]*>(.*)</body>", html, re.S | re.I)
    if not match:
        raise RuntimeError("article HTML has no <body>")
    return match.group(1).strip()


def compact_content(content):
    def one_style(match):
        style = re.sub(r"\s*;\s*", ";", match.group(1))
        style = re.sub(r"\s*:\s*", ":", style)
        return 'style="%s"' % style.rstrip(";")

    content = re.sub(r'style="([^"]*)"', one_style, content)
    content = re.sub(r"<!--.*?-->", "", content, flags=re.S)
    return content.strip()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--execute", action="store_true", help="really call WeChat APIs")
    parser.add_argument("--html", default=HTML, help="article HTML file")
    parser.add_argument("--cover", default=COVER, help="cover image file")
    parser.add_argument("--title", default=TITLE, help="article title")
    parser.add_argument("--digest", default=DIGEST, help="article digest")
    parser.add_argument("--source-url", default=CONTENT_SOURCE_URL, help="阅读原文 URL")
    parser.add_argument("--update-media-id", default="", help="update an existing draft in place instead of adding a new one")
    args = parser.parse_args()

    with open(args.html, encoding="utf-8") as f:
        raw_html = f.read()
    content = compact_content(extract_content(raw_html))
    refs = sorted(set(re.findall(r'src="(images/[^"]+)"', content)))
    projected = len(content) + len(refs) * 110

    print("title:", args.title, "(%d chars)" % len(args.title))
    print("author source: ~/.workbuddy/wechat.env")
    print("body: %d chars; projected after image URLs: %d / 20000" % (len(content), projected))
    print("cover:", args.cover, os.path.getsize(args.cover), "bytes")
    print("inline images:", len(refs))
    if projected >= 19000:
        print("WARNING: close to the WeChat 20000-character limit")
    if not os.path.isfile(args.cover):
        raise RuntimeError("cover image missing: " + args.cover)
    for ref in refs:
        path = os.path.join(HERE, ref)
        if not os.path.isfile(path):
            raise RuntimeError("inline image missing: " + path)

    if not args.execute:
        print("\n[DRY RUN] No network requests made. Add --execute to create the draft.")
        return

    cfg = read_env()
    token_res = http_json(
        API + "/cgi-bin/token?grant_type=client_credential&appid=%s&secret=%s"
        % (urllib.parse.quote(cfg["WECHAT_APPID"]), urllib.parse.quote(cfg["WECHAT_SECRET"]))
    )
    if "access_token" not in token_res:
        raise RuntimeError("access_token failed: %s" % token_res)
    token = token_res["access_token"]
    print("\naccess_token OK")

    url_map = {}
    for ref in refs:
        path = os.path.join(HERE, ref)
        res = http_upload(API + "/cgi-bin/media/uploadimg?access_token=" + token, path)
        if not res.get("url"):
            res2 = http_upload(
                API + "/cgi-bin/material/add_material?access_token=" + token + "&type=image",
                path,
            )
            if not res2.get("url"):
                raise RuntimeError("upload failed %s: %s / %s" % (ref, res, res2))
            url_map[ref] = res2["url"]
        else:
            url_map[ref] = res["url"]
        print("  uploaded", ref, "->", url_map[ref][:60])
    for ref, url in url_map.items():
        content = content.replace('src="%s"' % ref, 'src="%s"' % url)

    cover = http_upload(
        API + "/cgi-bin/material/add_material?access_token=" + token + "&type=image",
        args.cover,
    )
    if not cover.get("media_id"):
        raise RuntimeError("cover upload failed: %s" % cover)
    print("cover media_id OK")

    article = {
        "article_type": "news",
        "title": args.title,
        "author": cfg.get("WECHAT_AUTHOR", ""),
        "digest": args.digest,
        "content": content,
        "content_source_url": args.source_url,
        "thumb_media_id": cover["media_id"],
        "need_open_comment": 1,
        "only_fans_can_comment": 0,
    }
    if args.update_media_id:
        result = http_json(API + "/cgi-bin/draft/update?access_token=" + token,
                           {"media_id": args.update_media_id, "index": 0, "articles": article})
        if result.get("errcode", 0) != 0:
            raise RuntimeError("draft/update failed: %s" % result)
        media_id = args.update_media_id
        print("\ndraft updated: media_id =", media_id)
    else:
        result = http_json(API + "/cgi-bin/draft/add?access_token=" + token,
                           {"articles": [article]})
        if not result.get("media_id"):
            raise RuntimeError("draft/add failed: %s" % result)
        media_id = result["media_id"]
        print("\ndraft created: media_id =", media_id)

    listed = http_json(
        API + "/cgi-bin/draft/batchget?access_token=" + token,
        {"offset": 0, "count": 20, "no_content": 0},
    )
    items = listed.get("item", [])
    hit = next((item for item in items if item.get("media_id") == media_id), None)
    article = (hit.get("content") or {}).get("news_item", [{}])[0] if hit else None
    if article:
        print("verified in draft box:", article.get("title"),
              "| author =", article.get("author"),
              "| update_time =", hit.get("update_time"))
    else:
        print("draft created but not found in the first 20 items of draft/batchget")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("ERROR:", exc, file=sys.stderr)
        sys.exit(1)
