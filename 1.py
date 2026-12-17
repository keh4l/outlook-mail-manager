
import requests
import time

CLIENT_ID = "2b41f886-b5f8-4113-b102-4aa12ce02a57"

BASE_URL = "https://login.microsoftonline.com/consumers/oauth2/v2.0"

SCOPE = "offline_access User.Read Mail.Read"

# 获取设备授权码
response = requests.post(
    f"{BASE_URL}/devicecode",
    data={
        "client_id": CLIENT_ID,
        "scope": SCOPE
    },
    timeout=30
)

data = response.json()

if "device_code" not in data:
    print(data)
    exit(1)

print("请访问：", data["verification_uri"])
print("输入代码：", data["user_code"])

interval = data.get("interval", 5)
deadline = time.monotonic() + data["expires_in"]

# 等待用户完成微软官方授权
while time.monotonic() < deadline:
    time.sleep(interval)

    result = requests.post(
        f"{BASE_URL}/token",
        data={
            "grant_type": "urn:ietf:params:oauth:grant-type:device_code",
            "client_id": CLIENT_ID,
            "device_code": data["device_code"]
        },
        timeout=30
    ).json()

    if "refresh_token" in result:
        profile = requests.get(
            "https://graph.microsoft.com/v1.0/me",
            headers={
                "Authorization": "Bearer " + result["access_token"]
            },
            timeout=30
        )
        profile.raise_for_status()
        user = profile.json()

        email = user.get("mail") or user.get("userPrincipalName")

        print("\n授权成功！")
        print("\nClient ID:")
        print(CLIENT_ID)
        print("\nRefresh Token:")
        print(result["refresh_token"])

        print("\n邮箱管理器导入格式：")
        print(f"{email}--------{CLIENT_ID}----{result['refresh_token']}")
        break

    error = result.get("error")

    if error == "authorization_pending":
        continue

    if error == "slow_down":
        interval += 5
        continue

    print(result)
    break
else:
    print("授权超时，请重新运行脚本。")
