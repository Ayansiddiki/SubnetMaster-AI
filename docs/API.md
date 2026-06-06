# REST API

The backend uses Next.js Pages API Routes with shared TypeScript controllers and Zod request validation.

All endpoints accept `POST` requests and return JSON. The configured rewrites expose the requested root paths:

- `/calculate` -> `/api/calculate`
- `/vlsm` -> `/api/vlsm`
- `/flsm` -> `/api/flsm`
- `/overlap` -> `/api/overlap`
- `/summarize` -> `/api/summarize`

## Response Format

Success:

```json
{
  "ok": true,
  "data": {}
}
```

Error:

```json
{
  "ok": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request body failed validation.",
    "issues": [
      { "path": "cidr", "message": "CIDR prefix must be between 0 and 32." }
    ]
  }
}
```

## POST /calculate

Accepts one of these body shapes:

```json
{ "cidr": "192.168.1.42/24" }
```

```json
{ "ip": "192.168.1.42", "prefix": 24 }
```

```json
{ "ip": "192.168.1.42", "subnetMask": "255.255.255.0" }
```

Example response data includes normalized CIDR, subnet mask, wildcard mask, network address, broadcast address, first host, last host, total hosts, usable hosts, and binary forms.

## POST /vlsm

```json
{
  "baseCidr": "192.168.10.0/24",
  "requests": [
    { "name": "Users", "hosts": 50 },
    { "name": "Servers", "hosts": 10 },
    { "name": "PointToPoint", "hosts": 2 }
  ]
}
```

The response returns the normalized base CIDR and an `allocations` array. Requests are allocated largest-first internally and returned in caller order.

## POST /flsm

```json
{
  "baseCidr": "10.0.0.0/24",
  "subnetCount": 4,
  "hostsPerSubnet": 50,
  "names": ["A", "B", "C", "D"]
}
```

`hostsPerSubnet` and `names` are optional.

## POST /overlap

Check a list:

```json
{
  "cidrs": ["10.0.0.0/24", "10.0.0.128/25", "192.168.1.0/24"]
}
```

Check a pair:

```json
{
  "left": "10.0.0.0/24",
  "right": "10.0.0.128/25"
}
```

## POST /summarize

```json
{
  "cidrs": ["192.168.1.0/25", "192.168.1.128/25"]
}
```

Response:

```json
{
  "ok": true,
  "data": {
    "summary": ["192.168.1.0/24"]
  }
}
```

## Local Development

```bash
npm run dev
```

The API is available at `http://localhost:3000`.
