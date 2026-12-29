import '@servicenow/sdk/global'

declare global {
    namespace Now {
        namespace Internal {
            interface Keys extends KeysRegistry {
                explicit: {
                    'audit-delete-acl': {
                        table: 'sys_security_acl'
                        id: 'b87e420e528d40a1a8fcb74a1aa43e8d'
                    }
                    'audit-read-acl': {
                        table: 'sys_security_acl'
                        id: '9225a8f383f144ba8adf63657d74f9b5'
                    }
                    'audit-related-list-transactions': {
                        table: 'sys_ui_related_list_entry'
                        id: 'f31a1ac597634da9a2873344dc171fb2'
                    }
                    'audit-related-lists': {
                        table: 'sys_ui_related_list'
                        id: 'ca0a6ffe685e44dfa5f37aa825a3efab'
                    }
                    bom_json: {
                        table: 'sys_module'
                        id: 'a4f939336c8345d499bf4cdbf2cc6624'
                    }
                    'cleaner-audit': {
                        table: 'sys_auto_flush'
                        id: '64d64a3025454f5eb184b2f5968eaf76'
                    }
                    'cleaner-transaction': {
                        table: 'sys_auto_flush'
                        id: 'f6ff98093e0c433f9b12ae406d64711d'
                    }
                    'mcp-api': {
                        table: 'sys_ws_definition'
                        id: 'e456369f8db449f1a83d42f48f3ecddf'
                    }
                    'mcp-endpoint-acl': {
                        table: 'sys_security_acl'
                        id: '203bd857a60743bab6e1643156ad7532'
                    }
                    'mcp-get': {
                        table: 'sys_ws_operation'
                        id: '677904b45f534f2baa87285eef0b45a0'
                    }
                    'mcp-menu': {
                        table: 'sys_app_application'
                        id: 'bfb23638b000447d9684da9cffae4e28'
                    }
                    'mcp-module-audit': {
                        table: 'sys_app_module'
                        id: '33b6e1e1676d4578b019ab125bf2ee10'
                    }
                    'mcp-module-targets': {
                        table: 'sys_app_module'
                        id: '9c17d3f08abd4ccc8f1575fb1e8d1921'
                    }
                    'mcp-module-transactions': {
                        table: 'sys_app_module'
                        id: '0399dff749df4a01b328f7263e8fdac5'
                    }
                    'mcp-post': {
                        table: 'sys_ws_operation'
                        id: 'f31ab3958fd64bff8797c859ee92e932'
                    }
                    package_json: {
                        table: 'sys_module'
                        id: '68c328af6863486180cb3757305ffd47'
                    }
                    'request-timeout-ms': {
                        table: 'sys_properties'
                        id: '72407f08ee064672aa3ad3e6d5b3bc09'
                    }
                    'si-mcp-audit-log': {
                        table: 'sys_script_include'
                        id: 'bef3404b35e342a7b987eac83e8cf4d5'
                    }
                    'si-mcp-handler': {
                        table: 'sys_script_include'
                        id: '27addfae0d82446f9eda162193c98d53'
                    }
                    'si-mcp-modules': {
                        table: 'sys_script_include'
                        id: 'b8f6da6605ba4bdd8d1bbda5b6e621fb'
                    }
                    'si-mcp-staging': {
                        table: 'sys_script_include'
                        id: '049966ae70274aff9bb4c89c6aa5006d'
                    }
                    'si-mcp-target-client': {
                        table: 'sys_script_include'
                        id: 'fd1db0c2d2d646e4a97ac8380bd4db46'
                    }
                    'si-mcp-target-config': {
                        table: 'sys_script_include'
                        id: '47bbc8df9a9b4e23a4e1152a19e1f40c'
                    }
                    'si-mcp-transaction-log': {
                        table: 'sys_script_include'
                        id: 'a0847e2608144f7d9baf054b3d7e20d7'
                    }
                    src_server_bridge_ts: {
                        table: 'sys_module'
                        id: '0b469d199066425dbcd2ec69f12187aa'
                    }
                    src_server_config_ts: {
                        table: 'sys_module'
                        id: '90a021b1df1e4f3f80c251602586455e'
                    }
                    src_server_edge_audit_ts: {
                        table: 'sys_module'
                        id: 'efb60853a8c142bbb134ead8e7904337'
                        deleted: true
                    }
                    src_server_edge_client_ts: {
                        table: 'sys_module'
                        id: '590c0d89fe244eb788aa7bec69ee18b5'
                        deleted: true
                    }
                    src_server_edge_handler_ts: {
                        table: 'sys_module'
                        id: 'c5df3cb0741443ddaf6894918a0deb75'
                        deleted: true
                    }
                    src_server_edge_staging_ts: {
                        table: 'sys_module'
                        id: 'aa3731287a3342a1b5547397715b6591'
                        deleted: true
                    }
                    'src_server_edge_target-config_ts': {
                        table: 'sys_module'
                        id: '129f173565024f1694a4b954e797a852'
                        deleted: true
                    }
                    src_server_edge_transactions_ts: {
                        table: 'sys_module'
                        id: '939cb86ff85546cb84a3734e62ea51e8'
                        deleted: true
                    }
                    src_server_errors_ts: {
                        table: 'sys_module'
                        id: '801df87523ee43dfb99319823ef1e0f8'
                    }
                    src_server_helpers_ts: {
                        table: 'sys_module'
                        id: 'b0cb94e8094544588da0d5c8fe354094'
                    }
                    src_server_mcp_dispatch_ts: {
                        table: 'sys_module'
                        id: '3af653b5d6d14b20b8b4796274c05af8'
                    }
                    src_server_mcp_registry_ts: {
                        table: 'sys_module'
                        id: '32d7c178621e4e5b9f5962b966178e31'
                    }
                    src_server_mcp_server_ts: {
                        table: 'sys_module'
                        id: '985cb94250c842a7b802ba8e57a809dc'
                    }
                    src_server_metadata_ts: {
                        table: 'sys_module'
                        id: 'f658187c7f85457bbe993532a6b63379'
                    }
                    src_server_outbound_ts: {
                        table: 'sys_module'
                        id: 'b31ece8fbbdd4e47832dfdea88754495'
                    }
                    src_server_patterns_ts: {
                        table: 'sys_module'
                        id: 'a2b8ec9b92154d7c9c94a9f06ece1f3f'
                    }
                    src_server_policy_ts: {
                        table: 'sys_module'
                        id: '6a78ced738ec42ed8afd4ef72800a625'
                    }
                    src_server_profiles_ts: {
                        table: 'sys_module'
                        id: '2698fb492be54878ac1f9e256803a18a'
                    }
                    src_server_response_ts: {
                        table: 'sys_module'
                        id: '9d1f0bdf03fb42c8adf55f0d28e5b454'
                    }
                    src_server_schema_ts: {
                        table: 'sys_module'
                        id: '73f838662d7a4b7d9f9cfd78c52decbe'
                    }
                    src_server_tools_approvals_approvals_ts: {
                        table: 'sys_module'
                        id: '3ba4500b7bd747e5bed03477cc320f69'
                    }
                    src_server_tools_core_aggregate_ts: {
                        table: 'sys_module'
                        id: '7c706feaf7f0435bbf02e7edd3b0448b'
                    }
                    'src_server_tools_core_describe-table_ts': {
                        table: 'sys_module'
                        id: 'd0a8c896981447c785998d8c0f367699'
                    }
                    'src_server_tools_core_find-tables_ts': {
                        table: 'sys_module'
                        id: '4debe41d547f4d27ba1cff4572d3f62b'
                    }
                    'src_server_tools_core_get-choices_ts': {
                        table: 'sys_module'
                        id: '474feec2b94844388aee6b54e7a4a547'
                    }
                    'src_server_tools_core_get-record_ts': {
                        table: 'sys_module'
                        id: '3842f6c6114d4aaa99267cb25d78c8ba'
                    }
                    src_server_tools_core_query_ts: {
                        table: 'sys_module'
                        id: 'e1b08e96699a41d2aa8038c3d0ce4f32'
                    }
                    src_server_tools_core_whoami_ts: {
                        table: 'sys_module'
                        id: '1458f1e832194ab7963155076f22ec6b'
                    }
                    src_server_tools_development_artifacts_ts: {
                        table: 'sys_module'
                        id: '344d426c87eb4c1491645a75158772a9'
                    }
                    src_server_tools_development_shared_ts: {
                        table: 'sys_module'
                        id: '0e4ce0a135c748fa9b916e36fd1555ac'
                    }
                    src_server_tools_development_story_ts: {
                        table: 'sys_module'
                        id: 'cb3703c84815468289077a63910f464a'
                    }
                    'src_server_tools_development_update-sets_ts': {
                        table: 'sys_module'
                        id: '18b24c10bf654f22b63ff49f300703db'
                    }
                    src_server_tools_journal_journal_ts: {
                        table: 'sys_module'
                        id: '3db6c02b983c48a9abe8714e2171a5d1'
                    }
                    src_server_tools_knowledge_knowledge_ts: {
                        table: 'sys_module'
                        id: 'ed3beb3eac9a4cb4a74647f05f855e13'
                    }
                    src_server_tools_records_records_ts: {
                        table: 'sys_module'
                        id: 'b6f104d52ac2491d8fab37c39facb441'
                    }
                    src_server_tools_shared_ts: {
                        table: 'sys_module'
                        id: 'd8a4cb0b09cf4a4885268ee63bc1f80c'
                    }
                    'src_server_tools_write-shared_ts': {
                        table: 'sys_module'
                        id: '3641eb5105be43fc9f3e48153d819f09'
                    }
                    src_server_traffic_ts: {
                        table: 'sys_module'
                        id: '95574fb383e64b5c9928f9582b23ee09'
                    }
                    src_server_types_ts: {
                        table: 'sys_module'
                        id: '4851d9e2b7bb47ea8a2b70036874ed81'
                    }
                    'src_server_work-notes_ts': {
                        table: 'sys_module'
                        id: '39ee138b7c374a11a3ee5c373f9e3cff'
                    }
                    'target-create-acl': {
                        table: 'sys_security_acl'
                        id: '1e11b2683fa5499090d3bc587e96047a'
                    }
                    'target-delete-acl': {
                        table: 'sys_security_acl'
                        id: 'abfde05d2f294e828bb85dbee60547f1'
                    }
                    'target-read-acl': {
                        table: 'sys_security_acl'
                        id: '5e0e741331a64b7e9ebce25bd59fc206'
                    }
                    'target-write-acl': {
                        table: 'sys_security_acl'
                        id: '0b935b00c0174cbb8c14caa0568769df'
                    }
                    'transaction-delete-acl': {
                        table: 'sys_security_acl'
                        id: '0599b4d909b247678cff751dd4c81c8a'
                    }
                    'transaction-read-acl': {
                        table: 'sys_security_acl'
                        id: '362b2adca6204fc19065ee381265db50'
                    }
                }
                composite: [
                    {
                        table: 'sys_dictionary'
                        id: '03a2939fa158480f867557dd7ba1e03c'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'denied_fields'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '05163e5977b04cf9b0a350fe5d1c19ff'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'url'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '05e36aedb2254d26bd8fedb3dcd6c46e'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'writable_tables'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '080023b9561f4c268cc4b2cd07a1d178'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'target'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '09763863498743a980572c6834cebfe3'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'error_kind'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '0b121ee530134aff8732388ddea7c481'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'allowed_tables'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '0b5e25dc5f934d71a19250269b0641f4'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'write_tools'
                            position: '15'
                        }
                    },
                    {
                        table: 'sys_ui_form'
                        id: '0d75662e8d3b44cc880c15025e3fdf04'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            view: {
                                id: 'Default view'
                                key: {
                                    name: 'NULL'
                                }
                            }
                            sys_domain: 'global'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '0d8bdf646fa84f3094903d57363c3090'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'denied_fields'
                            position: '19'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '10952be56b524a8fa1314a5ef728647b'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: '.begin_split'
                            position: '0'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '110771ba997245b589d25ff9d25c803b'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'path'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '142245c5c72b4339b244bf3465ae963f'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'profiles'
                            position: '14'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '154ca6f58b3f4b6aaf1f8c1c5fa77e82'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'correlation_id'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '157a3ca32c1e4b1fbb6a33e9bf5750c1'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'active'
                            position: '5'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '1610134c47794d808c761085f3e81a1a'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'profile'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '165157d27a3546fbb522e82b5d194c36'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'basic_profile'
                        }
                    },
                    {
                        table: 'ua_table_licensing_config'
                        id: '16a71874a983468b939ca6a0a655a450'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '1a4332bbf443485d88831c13203a7fd8'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'record_sys_id'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '1bbe05b95ba34b8896fca3b3a3a03cf5'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_kind'
                            value: 'binary'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '1d31d5cb0b9f4878a5656c12616e5be2'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'tool'
                        }
                    },
                    {
                        table: 'sys_choice_set'
                        id: '1d7801c22d5a41bf8e9ab62efa223226'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'method'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '1de922c4e2f5487a9b8ffacfa867d409'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'error_kind'
                        }
                    },
                    {
                        table: 'sys_choice_set'
                        id: '207d82ac21e0419882ddeedebdff4621'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_kind'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '21779e13bbf94f9a84347f34ba68a387'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'oauth_profile'
                            position: '12'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '21a68aa4451e4dabbbd4d8a697c7065e'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'name'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: '2215ff5ee01a434d9c8a3ec06ac75ac8'
                        key: {
                            id: 'fd1db0c2d2d646e4a97ac8380bd4db46'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '23eccd758ebb45a7b30e2f853a16e894'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'allowed_tables'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '24f660075c5e4834b1e7922fe0ad551e'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'url'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '2907fd67475546fe8ffee42e3e1b9cef'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'audit'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '2945492287894556b38a152c5487ede5'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'method'
                            value: 'PATCH'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '2a539da058bc4d5281037019d13e63d7'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_bytes'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '2b664e8060254d23a50ed1557a1dfdc7'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'active'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '2ce879405e7f4d1b9b1845696e6fa439'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'error_message'
                        }
                    },
                    {
                        table: 'sys_ui_section'
                        id: '2d60ff257a6b447fbb327c5256e5abe6'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            caption: 'MCP Target'
                            view: {
                                id: 'Default view'
                                key: {
                                    name: 'NULL'
                                }
                            }
                            sys_domain: 'global'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '2d6f43bda4614785b0c7ac18274939d3'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'request_id'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '2e762ab23fa647fbbcc3f925c4a57953'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'environment'
                            position: '3'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '3093231a6df74a4e8e94288e93729da8'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'status'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '30cb39f3a90640faab88f785bed7f557'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_fields'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '3118ed11295e4717b3bc4c8ab90e5171'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'target'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '3326bdb20c384d38ac2ebe2122178ad5'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_kind'
                            value: 'binary'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '337d44c58bc143a5acbf89e071e2a901'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'error_kind'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '337f8f34de914b728f14fdd5455c8bf4'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'method'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '3749914efa494e93b302eb8e97314b29'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'ms'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '39aaabf028c74c32beb089e64e9f1bce'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: '.end_split'
                            position: '8'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '3a6027de63b145a29e76d3039831518f'
                        key: {
                            sys_security_acl: '0599b4d909b247678cff751dd4c81c8a'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '3bfe82686e0847f79a691f37bb88486e'
                        key: {
                            sys_security_acl: '9225a8f383f144ba8adf63657d74f9b5'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '3c5864520cc44d188a5528feaf745703'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'read_only'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '3f193573159b4213a241a9c15cbb94d0'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'fields'
                        }
                    },
                    {
                        table: 'sys_user_role'
                        id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                        key: {
                            name: 'x_1040823_mcp_now.admin'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '458d6398f6364d3097bca652892a7762'
                        key: {
                            sys_security_acl: '203bd857a60743bab6e1643156ad7532'
                            sys_user_role: {
                                id: '87d21114ddc64be2be93145ece7bdc98'
                                key: {
                                    name: 'x_1040823_mcp_now.user'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '459b378f6137435d88e80a86ba95a66d'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'writable_tables'
                            position: '18'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '46df23e90199455399396ebdfd91d506'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'write_tools'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '475702a209ea4b3d8d5d32538b4386cc'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'records'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '49b3c972e40e4ae19fc6ff5f1b7bea69'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'method'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '4bd4a96444e54478b4759d8decaf7153'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'sequence'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '4e11dfc700c841229b6b50a83a05c4e6'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'basic_profile'
                            position: '10'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '4efdb3823c36417792bded28fb154e71'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'tool'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '4fe3a7da4dae45cc8ad2d5ce11c03205'
                        key: {
                            sys_security_acl: 'abfde05d2f294e828bb85dbee60547f1'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '50b28cbb93c748bdb8607ba2a2ed2c9a'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'record_sys_id'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '51315426703a458f8d6361b95860ab4e'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'fields'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '5443ccb147ce4805969ef45242c2c51d'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'user'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '55b3f322e74f4613a1c0e332f7c19a98'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'oauth_profile'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '55db2f8bfbf145b09997ed4b55f44bd8'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'sn_status'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '5837e70772804589a96c9a30b9670392'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_kind'
                            value: 'text'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '5a17d77a63fc494ba139f5d9bda16f66'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'params'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '5b79c3f44dbf46ce90523445840e240e'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'name'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '62a7565f5c8f481dae5ff26f6e697a46'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_bytes'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '636f6f06060f41e89d1948dbef36088b'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'correlation_id'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '66b8ba9983914c8cbb12180b37d35edd'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '673f3d09026e4835ae1b0f311649ec58'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: '69dd0dec4491402091cb89b56f52c900'
                        key: {
                            id: '049966ae70274aff9bb4c89c6aa5006d'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '6ba6ed595f344628bb85eef75a414f06'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'target'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '6cbd50f4b1f44abaaaf4a507cc44e4ad'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'correlation_id'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '6dbf9d40d84b4323b5cc5031f0c467fe'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '715b49eda4844a8e9f4d05d326d20a0b'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_kind'
                            value: 'text'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '71e9742062c34f4195902882c8ada1c3'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: '.end_split'
                            position: '13'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '72d9fcdf12ca43c491cb341d4f7e11d3'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'auth_mode'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '735f6fb4280746e2bae95dcd58160e7f'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'target_table'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '764820019b3644b3ac582dff78e5867b'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'tool'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '7b30725a8afe4fbfab7e145a6c48b93b'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'user'
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: '7c3fbd85fb984312ae6ee6658bfc08aa'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '7fedbc0016654400bea20ccae09cf5af'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: '.split'
                            position: '4'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '81437acad0804ce683629dc819ef1e62'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_kind'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '86608b889fae4a5b9c67e2c00d2e7528'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'active'
                        }
                    },
                    {
                        table: 'sys_user_role'
                        id: '87d21114ddc64be2be93145ece7bdc98'
                        key: {
                            name: 'x_1040823_mcp_now.user'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '88c02b9e1da54833ad6fb65499f24610'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'records'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '8c43761e808049d0acf7540bfa3130da'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'error_message'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '8cded4a24e22429e95001277a50d3a7d'
                        key: {
                            sys_security_acl: '1e11b2683fa5499090d3bc587e96047a'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '8d5c2e7718544a1bba85cff264eb54bf'
                        key: {
                            sys_security_acl: '0b935b00c0174cbb8c14caa0568769df'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: '927c81969cef44e8a95445bef1180eb4'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                        }
                    },
                    {
                        table: 'sys_user_role_contains'
                        id: '92944807e0a24bbbbcb27dc7534e599f'
                        key: {
                            role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                            contains: {
                                id: '87d21114ddc64be2be93145ece7bdc98'
                                key: {
                                    name: 'x_1040823_mcp_now.user'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '92e12f7be2af4b75bd2d96087f3b4c7a'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'correlation_id'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '94e5ebddb4084751879c0eb23ecc8626'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'denied_tables'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice_set'
                        id: '94e9530ca63145e6a354970cf38d58fa'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'environment'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '96445b9518b54c78a9f17a068490c57c'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'environment'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '965aa22fdabd45569fcb73bdd5061626'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'target_url'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '972820c68dc548ae861606a3f49d6044'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'profile'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: '9aca2e7f6315425ebf72b09513f423bb'
                        key: {
                            logical_table_name: 'x_1040823_mcp_now_target'
                            col_name_string: 'name'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '9afd05150cb14ef69c5520a171a6ece3'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_kind'
                            value: 'json'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '9b0e18ac8d534016bdc5841221d5ef0c'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'sequence'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '9b8d41aebd96495a8919208ba324a11f'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_kind'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '9dca63c59300414ab08fb0f0961b070d'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'environment'
                            value: 'test'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'ua_table_licensing_config'
                        id: '9edb289836264cc19d62bd9d344a2485'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '9f51413fa4d8407a90b6c7a827fff721'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'method'
                            value: 'DELETE'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a026cf4b4f72461aa249a771c684d006'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'oauth_profile'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'a1c68e093b5b4f51aac4271adca423fb'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'target_url'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: 'a4e8030fcf5b4c91b8ff27401c6c9560'
                        key: {
                            id: '47bbc8df9a9b4e23a4e1152a19e1f40c'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a50695ba9280437bb163f066b6cb0964'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'is_error'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a5f7e96d834c4f9697f5c7aee059f1bb'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'path'
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: 'a64baeeabbb84e3f8a5768c0809a961c'
                        key: {
                            id: 'b8f6da6605ba4bdd8d1bbda5b6e621fb'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'a7eb983b7cc54ad9b1ed1aff73737860'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'status'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a9367e5f62764bb68c62bf09263b4320'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'target'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a95141fad4d049bcbce0b508d50e370b'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'profile'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: 'aa6c32048ad04e249b3fbe138c1c9bf9'
                        key: {
                            logical_table_name: 'x_1040823_mcp_now_transaction'
                            col_name_string: 'sys_created_on'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'ac27dd8b2597424cafe648288011380c'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'environment'
                            value: 'production'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'ade8e1bb330a4a39bf13fbb34376398e'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_kind'
                            value: 'none'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'afdfeedc0ca84b0a88310cbad05bed42'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'is_error'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: 'b0635463b77741ef90df3322e01e9fc7'
                        key: {
                            logical_table_name: 'x_1040823_mcp_now_transaction'
                            col_name_string: 'audit'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'b07312e95e5541869c39d7ec81fd0899'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_kind'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: 'b1264228c4f047df9747de9ff67e5d6a'
                        key: {
                            id: 'bef3404b35e342a7b987eac83e8cf4d5'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'b2530b01a93c4acc89446b34ffd8a424'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'profile'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'b2f477401b614edf84b63a456b06a258'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'b3b1f23574bb4aa3a656332d16f2281a'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'error_kind'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'b3f02c1d28bd4390a6b9c60c9d2eb304'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'denied_fields'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'b7350b10c0f74bc488e84e51b60801f7'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: '.split'
                            position: '11'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'b87c83c05c624632827ab71813286b09'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'denied_tables'
                            position: '17'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'b9d33d72599841ecbc92d6f32479d474'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'auth_mode'
                            position: '7'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'bab04f871acd4d728ffaf8120fe9a42d'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'user'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'bb76c92ca0734e8f86ac320aaade7d27'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'request_id'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'bd9b5be775254104b0548e172d3a63d0'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'target_table'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice_set'
                        id: 'bde927e3471d43afa3dd1eea2ab7d867'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'auth_mode'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'bdf1c7379d544866a9fc347ce17d094c'
                        key: {
                            sys_security_acl: '362b2adca6204fc19065ee381265db50'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: 'bf0102e23e014bc39a94d9aefbd707bf'
                        key: {
                            id: '27addfae0d82446f9eda162193c98d53'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'c00add9b2907441aab60851e5b3eb0d0'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'basic_profile'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'c102e1f6a8ac4a46919f226cfdf7ccb7'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'url'
                            position: '2'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'c3c638940736431f9994b6b34bb01a8f'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'allowed_tables'
                            position: '16'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'c5bb424e37124b2fa223bfa591c132e9'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'write_tools'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'c6d4d7ac0211474aa7e8c027f38058b0'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'user'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: 'c6e5f289dd834f87922947bc214c26bf'
                        key: {
                            logical_table_name: 'x_1040823_mcp_now_audit'
                            col_name_string: 'sys_created_on'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'c937ce2b727d4624a596feea044ad89a'
                        key: {
                            sys_security_acl: '5e0e741331a64b7e9ebce25bd59fc206'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'c953ff7f280b44eba5d01f73f0400cc5'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'read_only'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'c970b5d6f6624a9eb65739d0764f4b14'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'audit'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'ca2510f0e1a64a54bd82d91ab7e93723'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'tool'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'cd0c7f7510b94cdcba172b9c588779d6'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'params'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice_set'
                        id: 'ce34e130f9994fcb84029eb799fc0a28'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_kind'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'ce65b0b77cb74c85a05ca1bc8440b01b'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'cf7b0d48e77d4d159a9940b025c41519'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_fields'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'cf9eebc2d77a43a69aeb7b27d71d990b'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'auth_mode'
                            value: 'per_user'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'd0a80e1282684ab2a493cb6b189d0284'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_kind'
                            value: 'json'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'd4105d46415b4db698f164b8c0572188'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'ms'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'd4da8cd1dab8471196bcccf2c1f92b03'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'auth_mode'
                            value: 'service'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: 'd5ce5e76aa6a408f844f50e12187233d'
                        key: {
                            logical_table_name: 'x_1040823_mcp_now_transaction'
                            col_name_string: 'correlation_id'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'd84278d4ed0b41e6963faeb92e60b71a'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'ms'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'da4d29e989b34734ac76736293f246b1'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'method'
                            value: 'GET'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'dad09f849717434696861168f99f7a5e'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_kind'
                            value: 'none'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'dbd45d2de22245678a2f6c40ac5ccb1a'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'name'
                            position: '1'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'dd721ad36fab463196fe28b897a44aa7'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'environment'
                            value: 'development'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'ddbb7e2978674993a30259cd45da1302'
                        key: {
                            sys_security_acl: 'b87e420e528d40a1a8fcb74a1aa43e8d'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'deae1f4bdef845f6851d6b73472d9d0e'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'environment'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'df9017624d8d410c9b2622ec1dd4ef7b'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'denied_tables'
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: 'dfc0b9dd787146dfba8e591784031beb'
                        key: {
                            id: 'a0847e2608144f7d9baf054b3d7e20d7'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'e0fe40f067d24dcd8bdbedd019fb0a5b'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_bytes'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'e1c7d8ca85e14d6ab88d2fd61ac0b524'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'environment'
                            value: 'uat'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'e1ed9e2622c340c38338236a45c0f538'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_kind'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'e4c2815e314149288ed6578ecb3b6362'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'sn_status'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'e62b6fc13db4443b99e93fb69060b358'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'read_only'
                            position: '6'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'e6e1071ee3f3487087c9deb9ac03db1b'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: '.begin_split'
                            position: '9'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'e90fcf9fd35846408f4f770028ea5445'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'profiles'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'e94972ca8b1e4c9a8c6d03c420c1476d'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'auth_mode'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: 'e9e3bccb42304d7a8a6418a15700aefc'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'ed0030da96f74267bfea1feca1976596'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'is_error'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'ed4127b9870c42d8bc15c07ae5f4f91b'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'method'
                            value: 'POST'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'f0fadbf042144b58a8a4736b5d63768b'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'is_error'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_form_section'
                        id: 'f15b480365cb4b70ac19bc720cbda14d'
                        key: {
                            sys_ui_form: {
                                id: '0d75662e8d3b44cc880c15025e3fdf04'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                        }
                    },
                    {
                        table: 'ua_table_licensing_config'
                        id: 'f657fd8b45f247319eb9602a54809bdd'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'f6f9bc65cfdb4aa194d82665ba3da908'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'f89cd6fcf1a54de6b241a71b91518ddd'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'profiles'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'f998dc57417d42c2a71b63516422f8b4'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_bytes'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'fbb818dfb012498f87b630d88a01fc36'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'writable_tables'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'fe5f4a1f7ac24c1093cb16b4c84617da'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'ms'
                            language: 'en'
                        }
                    },
                ]
            }
        }
    }
}
