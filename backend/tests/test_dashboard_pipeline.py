




def test_dashboard_endpoint(client, login):
    headers = login("admin")

    response = client.get(
        "/dashboard",
        headers=headers,
    )

    assert response.status_code == 200

    data = response.json()

    assert "total_customers" in data
    assert "total_opportunities" in data
    assert "total_pipeline_value" in data
    assert "won_value" in data
    assert "lost_value" in data
    assert "opportunities_by_stage" in data
    assert "pending_activities" in data
    assert "overdue_activities" in data
    assert "upcoming_activities" in data


def test_pipeline_endpoint(client, login):
    headers = login("admin")

    response = client.get(
        "/pipeline",
        headers=headers,
    )

    assert response.status_code == 200

    data = response.json()

    assert "prospect" in data
    assert "contacted" in data
    assert "proposal" in data
    assert "negotiation" in data
    assert "won" in data
    assert "lost" in data


def test_dashboard_requires_authentication(client, login):
    response = client.get("/dashboard")

    assert response.status_code == 401


def test_pipeline_requires_authentication(client, login):
    response = client.get("/pipeline")

    assert response.status_code == 401